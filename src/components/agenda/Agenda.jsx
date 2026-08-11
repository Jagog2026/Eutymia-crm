import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../../lib/supabase';
import { Plus, Lock, Trash2, Pencil, DollarSign, AlertCircle } from 'lucide-react';
import NewAppointmentModal from './NewAppointmentModal';
import BlockScheduleModal from './BlockScheduleModal';
import PaymentProofModal from './PaymentProofModal';
import ConfirmDialog from './ConfirmDialog';
import AgendaSidebar from './AgendaSidebar';
import AgendaHeader from './AgendaHeader';
import AgendaGrid from './AgendaGrid';

// Build the visible date range (as local YYYY-MM-DD strings) for the given base date + view.
// Local date strings avoid the UTC shift that toISOString() introduces in UTC- timezones.
function getDateRange(baseDate, view) {
  const start = new Date(baseDate);
  const end = new Date(baseDate);

  if (view === 'week') {
    const day = start.getDay();
    const diff = start.getDate() - day + (day === 0 ? -6 : 1);
    start.setDate(diff);
    start.setHours(0, 0, 0, 0);

    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
  } else {
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
  }

  const fmtDate = (d) => {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };
  return { startDateStr: fmtDate(start), endDateStr: fmtDate(end) };
}

export default function Agenda({ onReportsRefresh, userRole, therapistId }) {
  // State
  const [view, setView] = useState('day'); // 'day' | 'week'
  const [currentDate, setCurrentDate] = useState(new Date());
  const [appointments, setAppointments] = useState([]);
  const [therapists, setTherapists] = useState([]);
  const [selectedTherapists, setSelectedTherapists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState('CONNECTING');
  const [canViewAllTherapists, setCanViewAllTherapists] = useState(false);

  // Modals & Menus
  const [showNewAppointmentModal, setShowNewAppointmentModal] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [showPaymentProofModal, setShowPaymentProofModal] = useState(false);
  const [newAppointmentDetails, setNewAppointmentDetails] = useState(null);
  const [currentAppointmentForProof, setCurrentAppointmentForProof] = useState(null);
  const [appointmentMenu, setAppointmentMenu] = useState(null);
  const [showMenu, setShowMenu] = useState(null); // Context menu for empty slots
  const [pendingDelete, setPendingDelete] = useState(null);
  const [actionError, setActionError] = useState(null);

  const fetchAbortRef = useRef(null);
  const actionErrorTimeoutRef = useRef(null);

  // Kept in sync so the Realtime handler (subscribed once) always reads the current filter.
  const selectedTherapistsRef = useRef(selectedTherapists);
  const currentDateRef = useRef(currentDate);
  const viewRef = useRef(view);
  useEffect(() => { selectedTherapistsRef.current = selectedTherapists; }, [selectedTherapists]);
  useEffect(() => { currentDateRef.current = currentDate; }, [currentDate]);
  useEffect(() => { viewRef.current = view; }, [view]);

  const showActionError = useCallback((message) => {
    setActionError(message);
    if (actionErrorTimeoutRef.current) clearTimeout(actionErrorTimeoutRef.current);
    actionErrorTimeoutRef.current = setTimeout(() => setActionError(null), 4000);
  }, []);

  useEffect(() => () => {
    if (actionErrorTimeoutRef.current) clearTimeout(actionErrorTimeoutRef.current);
  }, []);

  // Close menus on Escape / handle keyboard shortcuts
  useEffect(() => {
    const isModalOpen = showNewAppointmentModal || showBlockModal || showPaymentProofModal ||
      !!pendingDelete || !!showMenu || !!appointmentMenu;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowMenu(null);
        setAppointmentMenu(null);
        setPendingDelete(null);
        return;
      }

      const t = e.target;
      const isTypingTarget = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (isModalOpen || isTypingTarget) return;

      if (e.key === 'ArrowLeft') { e.preventDefault(); handlePrev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); handleNext(); }
      else if (e.key === 't' || e.key === 'T') { e.preventDefault(); handleToday(); }
      else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); handleNewAppointment(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showNewAppointmentModal, showBlockModal, showPaymentProofModal, pendingDelete, showMenu, appointmentMenu, currentDate, view, selectedTherapists]);

  // Initial Load
  useEffect(() => {
    loadInitialData();
  }, []);

  // Fetch appointments when dependencies change
  useEffect(() => {
    if (!loading && therapists.length > 0) {
      fetchAppointments();
    }
  }, [currentDate, view, selectedTherapists, loading]);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      // 1. Get Therapists
      const { data: therapistsData } = await supabase
        .from('therapists')
        .select('*')
        .eq('active', true)
        .order('name');

      if (therapistsData) {
        setTherapists(therapistsData);

        // 2. Determine User Role & Selection based on props
        const canSeeAll = userRole === 'admin' || userRole === 'reception';
        setCanViewAllTherapists(canSeeAll);

        // 3. Set selected therapists based on role
        if (canSeeAll) {
          setSelectedTherapists(therapistsData.map(t => t.id));
        } else if (therapistId) {
          // Therapist sees only themselves (no puede cambiar)
          setSelectedTherapists([therapistId]);
        } else {
          // Usuario regular no debería estar aquí, pero por si acaso
          setSelectedTherapists([]);
        }
      }
    } catch (error) {
      console.error('Error loading initial data:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchAppointments = async (baseDate = currentDate) => {
    if (selectedTherapists.length === 0) {
      setAppointments([]);
      return;
    }

    // Cancel any in-flight request so a slow, stale response can never overwrite a newer one.
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;
    setRefreshing(true);

    try {
      const { startDateStr, endDateStr } = getDateRange(baseDate, view);

      const { data, error } = await supabase
        .from('appointments')
        .select('*, therapists(name, color)')
        .in('therapist_id', selectedTherapists)
        .gte('date', startDateStr)
        .lte('date', endDateStr)
        .abortSignal(controller.signal);

      if (error) throw error;
      setAppointments(data || []);
    } catch (error) {
      if (error?.name === 'AbortError') return; // superseded by a newer request
      console.error('Error fetching appointments:', error);
    } finally {
      if (fetchAbortRef.current === controller) setRefreshing(false);
    }
  };

  // ── Realtime: keep the agenda in sync across tabs/users ──────────
  const therapistsById = useMemo(() => {
    const map = {};
    therapists.forEach(t => { map[t.id] = { name: t.name, color: t.color }; });
    return map;
  }, [therapists]);

  const handleRealtimeChange = useCallback((payload) => {
    if (payload.eventType === 'DELETE') {
      const oldId = payload.old?.id;
      if (!oldId) return;
      setAppointments(list => list.filter(a => a.id !== oldId));
      return;
    }

    const row = payload.new;
    if (!row) return;

    const { startDateStr, endDateStr } = getDateRange(currentDateRef.current, viewRef.current);
    const isVisible = selectedTherapistsRef.current.includes(row.therapist_id) &&
      row.date >= startDateStr && row.date <= endDateStr;

    const merged = { ...row, therapists: therapistsById[row.therapist_id] };

    setAppointments(list => {
      const exists = list.some(a => a.id === row.id);
      if (!isVisible) return exists ? list.filter(a => a.id !== row.id) : list;
      if (exists) return list.map(a => (a.id === row.id ? { ...a, ...merged } : a));
      return [...list, merged];
    });
  }, [therapistsById]);

  useEffect(() => {
    if (therapists.length === 0) return;

    const channel = supabase
      .channel('agenda-appointments')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, handleRealtimeChange)
      .subscribe((status) => setRealtimeStatus(status));

    return () => {
      supabase.removeChannel(channel);
    };
  }, [therapists, handleRealtimeChange]);

  // Date Navigation
  const handlePrev = () => {
    const newDate = new Date(currentDate);
    if (view === 'week') newDate.setDate(newDate.getDate() - 7);
    else newDate.setDate(newDate.getDate() - 1);
    setCurrentDate(newDate);
  };

  const handleNext = () => {
    const newDate = new Date(currentDate);
    if (view === 'week') newDate.setDate(newDate.getDate() + 7);
    else newDate.setDate(newDate.getDate() + 1);
    setCurrentDate(newDate);
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentDate(today);
    if (view !== 'day') setView('day');
    fetchAppointments(today);
  };

  // Interactions
  const handleTimeClick = (e, time, therapistId, date) => {
    e.stopPropagation();
    const x = e.clientX;
    const y = e.clientY;
    const menuWidth = 192; // w-48
    const menuHeight = 110; // 2 buttons + padding + spacing

    // Clamp values to stay within viewport with a 10px margin
    const adjustedX = Math.max(10, Math.min(x, window.innerWidth - menuWidth - 10));
    const adjustedY = Math.max(10, Math.min(y, window.innerHeight - menuHeight - 10));

    setShowMenu({ x: adjustedX, y: adjustedY, time, therapistId, date });
    setAppointmentMenu(null);
  };

  const handleAppointmentClick = (e, appointment) => {
    e.stopPropagation();
    const x = e.clientX;
    const y = e.clientY;
    const menuWidth = 192; // w-48
    const menuHeight = 420; // 10+ items + borders + padding

    // Clamp values to stay within viewport with a 10px margin
    const adjustedX = Math.max(10, Math.min(x, window.innerWidth - menuWidth - 10));
    const adjustedY = Math.max(10, Math.min(y, window.innerHeight - menuHeight - 10));

    setAppointmentMenu({ x: adjustedX, y: adjustedY, appointment });
    setShowMenu(null);
  };

  const handleNewAppointment = (time = null, therapistId = null, date = null) => {
    setNewAppointmentDetails({
      time,
      therapistId: therapistId || (selectedTherapists.length === 1 ? selectedTherapists[0] : null),
      date: date || currentDate
    });
    setShowNewAppointmentModal(true);
    setShowMenu(null);
  };

  const handleBlockSchedule = (time = null, therapistId = null, date = null) => {
    setNewAppointmentDetails({
      time,
      therapistId: therapistId || (selectedTherapists.length === 1 ? selectedTherapists[0] : null),
      date: date || currentDate
    });
    setShowBlockModal(true);
    setShowMenu(null);
  };

  const handleDrop = async (appointmentId, newDate, newTherapistId) => {
    const snapshot = appointments.find(a => a.id === appointmentId);
    if (!snapshot) return;

    try {
      const newH = newDate.getHours();
      const newM = newDate.getMinutes();
      const pad = (n) => String(n).padStart(2, '0');
      const timeStr = `${pad(newH)}:${pad(newM)}`;
      // Use local date components to avoid UTC-offset date shift
      const dateStr = `${newDate.getFullYear()}-${pad(newDate.getMonth() + 1)}-${pad(newDate.getDate())}`;

      const updates = { date: dateStr, time: timeStr };

      // Preserve duration when moving
      if (snapshot.time && snapshot.end_time) {
        const [sh, sm] = snapshot.time.split(':').map(Number);
        const [eh, em] = snapshot.end_time.split(':').map(Number);
        const durationMin = (eh * 60 + em) - (sh * 60 + sm);
        if (durationMin > 0) {
          const endMin = newH * 60 + newM + durationMin;
          updates.end_time = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
        }
      }

      if (newTherapistId) updates.therapist_id = newTherapistId;

      // Optimistic patch — the joined `therapists` field doesn't follow the FK change on its own.
      const optimisticPatch = { ...updates };
      if (newTherapistId && newTherapistId !== snapshot.therapist_id) {
        const t = therapists.find(t => t.id === newTherapistId);
        if (t) optimisticPatch.therapists = { name: t.name, color: t.color };
      }
      setAppointments(list => list.map(a => (a.id === appointmentId ? { ...a, ...optimisticPatch } : a)));

      const { error } = await supabase.from('appointments').update(updates).eq('id', appointmentId);
      if (error) throw error;
    } catch (error) {
      console.error('Error moving appointment:', error);
      setAppointments(list => list.map(a => (a.id === appointmentId ? snapshot : a)));
      showActionError('No se pudo mover la cita.');
    }
  };

  // Menu Actions
  const updateStatus = async (status) => {
    if (!appointmentMenu?.appointment) return;
    const target = appointmentMenu.appointment;
    setAppointmentMenu(null);
    setAppointments(list => list.map(a => (a.id === target.id ? { ...a, status } : a)));

    const { error } = await supabase.from('appointments').update({ status }).eq('id', target.id);
    if (error) {
      setAppointments(list => list.map(a => (a.id === target.id ? target : a)));
      showActionError('No se pudo actualizar el estado.');
    }
  };

  const updatePayment = async (status) => {
    if (!appointmentMenu?.appointment) return;
    const target = appointmentMenu.appointment;

    if (status === 'paid') {
      setCurrentAppointmentForProof(target);
      setShowPaymentProofModal(true);
      setAppointmentMenu(null);
      return;
    }

    setAppointmentMenu(null);
    setAppointments(list => list.map(a => (a.id === target.id ? { ...a, payment_status: status } : a)));

    const { error } = await supabase.from('appointments').update({ payment_status: status }).eq('id', target.id);
    if (error) {
      setAppointments(list => list.map(a => (a.id === target.id ? target : a)));
      showActionError('No se pudo actualizar el pago.');
    }
  };

  const handlePaymentSaved = (patch) => {
    setAppointments(list => list.map(a => (a.id === patch.id ? { ...a, ...patch } : a)));
    if (onReportsRefresh) onReportsRefresh();
  };

  const handleDelete = () => {
    if (!appointmentMenu?.appointment) return;
    setPendingDelete(appointmentMenu.appointment);
    setAppointmentMenu(null);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const removed = pendingDelete;
    setPendingDelete(null);
    setAppointments(list => list.filter(a => a.id !== removed.id));

    const { error } = await supabase.from('appointments').delete().eq('id', removed.id);
    if (error) {
      setAppointments(list => [...list, removed]);
      showActionError('No se pudo eliminar la cita.');
    }
  };

  const handleEdit = () => {
    if (!appointmentMenu?.appointment) return;
    const app = appointmentMenu.appointment;

    if (app.status === 'blocked') {
      setNewAppointmentDetails({
        id: app.id,
        block_reason: app.block_reason || app.notes || '',
        startDate: `${app.date}T${app.time}`,
        endDate: `${app.date}T${app.end_time || '23:59'}`,
        therapistId: app.therapist_id,
      });
      setShowBlockModal(true);
    } else {
      setNewAppointmentDetails({
        id: app.id,
        patient_name: app.patient_name,
        patient_phone: app.patient_phone || '',
        patient_email: app.patient_email || '',
        service: app.service,
        branch: app.branch || '',
        date: new Date(app.date + 'T00:00:00'),
        time: app.time,
        end_time: app.end_time,
        therapistId: app.therapist_id,
        notes: app.notes,
        status: app.status,
        payment_status: app.payment_status,
        estimated_value: app.estimated_value,
      });
      setShowNewAppointmentModal(true);
    }
    setAppointmentMenu(null);
  };

  const selectedTherapistName = useMemo(() => {
    if (selectedTherapists.length === 1) {
      const therapist = therapists.find(t => t.id === selectedTherapists[0]);
      return therapist ? therapist.name : '';
    } else if (selectedTherapists.length > 1) {
      return 'Múltiples Terapeutas';
    }
    return 'Ningún Terapeuta Seleccionado';
  }, [selectedTherapists, therapists]);

  return (
    <div className="flex h-full bg-gradient-to-br from-slate-50 dark:from-slate-900 via-white dark:via-slate-900 to-slate-100 dark:to-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-xl" onClick={() => { setShowMenu(null); setAppointmentMenu(null); }}>
      {/* Sidebar */}
      <AgendaSidebar
        currentDate={currentDate}
        onDateChange={setCurrentDate}
        therapists={therapists}
        selectedTherapists={selectedTherapists}
        canViewAllTherapists={canViewAllTherapists}
        onToggleTherapist={(id) => {
          if (!canViewAllTherapists) return; // Prevent toggling if not allowed
          setSelectedTherapists(prev =>
            prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]
          );
        }}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-[#111111]">
        <AgendaHeader
          currentDate={currentDate}
          onPrev={handlePrev}
          onNext={handleNext}
          onToday={handleToday}
          onRefresh={fetchAppointments}
          onNewAppointment={() => handleNewAppointment()}
          view={view}
          setView={(v) => { setView(v); setShowMenu(null); setAppointmentMenu(null); }}
          selectedTherapistName={selectedTherapistName}
          refreshing={refreshing}
          realtimeStatus={realtimeStatus}
        />

        <div className="flex-1 overflow-hidden relative">
          <AgendaGrid
            date={currentDate}
            view={view}
            appointments={appointments}
            therapists={therapists}
            selectedTherapists={selectedTherapists}
            loading={loading}
            onTimeClick={handleTimeClick}
            onAppointmentClick={handleAppointmentClick}
            onDrop={handleDrop}
          />
        </div>
      </div>

      {/* Context Menus */}
      {showMenu && createPortal(
        <div className="fixed bg-white dark:bg-[#111111] rounded-md shadow-xl border border-gray-200 dark:border-slate-800 py-1 z-[9999] w-48" style={{ top: showMenu.y, left: showMenu.x }}>
          <button onClick={() => handleNewAppointment(showMenu.time, showMenu.therapistId, showMenu.date)} className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors">
            <Plus size={16} /> Nueva Cita
          </button>
          <button onClick={() => handleBlockSchedule(showMenu.time, showMenu.therapistId, showMenu.date)} className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors">
            <Lock size={16} /> Bloquear Horario
          </button>
        </div>,
        document.body
      )}

      {appointmentMenu && createPortal(
        <div className="fixed bg-white dark:bg-[#111111] rounded-md shadow-xl border border-gray-200 dark:border-slate-800 py-1 z-[9999] w-48" style={{ top: appointmentMenu.y, left: appointmentMenu.x }}>
          <div className="flex bg-slate-100 dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-gray-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700 mb-1">Acciones</div>
          <button onClick={handleEdit} className="w-full text-left px-4 py-2 text-sm text-gray-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors">
            <Pencil size={16} /> Editar
          </button>

          {appointmentMenu.appointment.status !== 'blocked' && (
            <>
              <div className="border-t border-slate-200 dark:border-slate-700 my-1"></div>
              <button onClick={() => updateStatus('reservado')} className="w-full text-left px-4 py-2 text-sm text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/40 flex items-center gap-2 transition-colors">
                <div className="w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400"></div> Reservar
              </button>
              <button onClick={() => updateStatus('confirmada')} className="w-full text-left px-4 py-2 text-sm text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/40 flex items-center gap-2 transition-colors">
                <div className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400"></div> Confirmar
              </button>
              <button onClick={() => updateStatus('asiste')} className="w-full text-left px-4 py-2 text-sm text-cyan-700 dark:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-900/40 flex items-center gap-2 transition-colors">
                <div className="w-2 h-2 rounded-full bg-cyan-500 dark:bg-cyan-400"></div> Asiste
              </button>
              <button onClick={() => updateStatus('no_asistio')} className="w-full text-left px-4 py-2 text-sm text-orange-700 dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-900/40 flex items-center gap-2 transition-colors">
                <div className="w-2 h-2 rounded-full bg-orange-500 dark:bg-orange-400"></div> No asistió
              </button>
              <button onClick={() => updateStatus('cancelado')} className="w-full text-left px-4 py-2 text-sm text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40 flex items-center gap-2 transition-colors">
                <div className="w-2 h-2 rounded-full bg-purple-600 dark:bg-purple-400"></div> Cancelar
              </button>
              <button onClick={() => updateStatus('pendiente')} className="w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors">
                <div className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500"></div> Pendiente
              </button>
              <div className="border-t border-slate-200 dark:border-slate-700 my-1"></div>
              <button onClick={() => updatePayment('paid')} className="w-full text-left px-4 py-2 text-sm text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/40 flex items-center gap-2 transition-colors">
                <DollarSign size={16} /> Registrar Pago
              </button>
            </>
          )}

          <div className="border-t border-slate-200 dark:border-slate-700 my-1"></div>
          <button onClick={handleDelete} className="w-full text-left px-4 py-2 text-sm text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/40 flex items-center gap-2 transition-colors">
            <Trash2 size={16} /> Eliminar
          </button>
        </div>,
        document.body
      )}

      {/* Modals */}
      <NewAppointmentModal
        isOpen={showNewAppointmentModal}
        onClose={() => setShowNewAppointmentModal(false)}
        initialDetails={newAppointmentDetails}
        onSave={fetchAppointments}
        therapists={therapists}
        userRole={userRole}
        therapistId={therapistId}
      />
      <BlockScheduleModal
        isOpen={showBlockModal}
        onClose={() => setShowBlockModal(false)}
        initialDetails={newAppointmentDetails}
        onSave={fetchAppointments}
      />
      <PaymentProofModal
        isOpen={showPaymentProofModal}
        onClose={() => setShowPaymentProofModal(false)}
        appointment={currentAppointmentForProof}
        onSaved={handlePaymentSaved}
      />
      <ConfirmDialog
        isOpen={!!pendingDelete}
        title="Eliminar cita"
        message={pendingDelete ? `¿Eliminar la cita de ${pendingDelete.patient_name || 'este paciente'}? Esta acción no se puede deshacer.` : ''}
        confirmLabel="Eliminar"
        destructive
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />

      {/* Action error toast */}
      {actionError && (
        <div className="fixed bottom-4 right-4 z-[70] flex items-center gap-2 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm px-4 py-3 rounded-lg shadow-lg">
          <AlertCircle size={16} className="shrink-0" />
          {actionError}
        </div>
      )}
    </div>
  );
}
