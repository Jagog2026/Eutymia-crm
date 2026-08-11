import React, { useEffect, useRef, useState } from 'react';
import { DollarSign, User, Lock } from 'lucide-react';

export default function AgendaGrid({
  date,
  view,
  appointments,
  therapists,
  selectedTherapists,
  loading,
  onTimeClick,
  onAppointmentClick,
  onDrop
}) {
  const hours = Array.from({ length: 15 }, (_, i) => i + 8); // 08:00 to 22:00
  const hourHeight = 84;
  const timeColumnWidth = 64;
  const columnMinWidth = 240;
  const weekColumnMinWidth = 240;

  const statusConfig = {
    blocked:    { label: 'Bloqueado',  dot: 'bg-slate-400',   card: 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 ring-slate-200/50 dark:ring-slate-700/50',  badge: 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600' },
    pendiente:  { label: 'Pendiente',  dot: 'bg-slate-400',   card: 'bg-slate-50 dark:bg-[#1a1a1a] border-slate-200 dark:border-[#2a2a2a] ring-slate-200/50 dark:ring-[#2a2a2a]/50', badge: 'bg-slate-100 dark:bg-[#222222] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-[#333333]' },
    reservado:  { label: 'Reservado',  dot: 'bg-blue-600',    card: 'bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800 ring-blue-200/50 dark:ring-blue-900/50',   badge: 'bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' },
    confirmada: { label: 'Confirmada', dot: 'bg-amber-500',   card: 'bg-amber-50 dark:bg-amber-900/30 border-amber-200 dark:border-amber-800 ring-amber-200/50 dark:ring-amber-900/50',  badge: 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800' },
    asiste:     { label: 'Asiste',     dot: 'bg-cyan-500',    card: 'bg-cyan-50 dark:bg-cyan-900/30 border-cyan-200 dark:border-cyan-800 ring-cyan-200/50 dark:ring-cyan-900/50',   badge: 'bg-cyan-100 dark:bg-cyan-900/50 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800' },
    no_asistio: { label: 'No asistió', dot: 'bg-orange-500',  card: 'bg-orange-50 dark:bg-orange-900/30 border-orange-200 dark:border-orange-800 ring-orange-200/50 dark:ring-orange-900/50', badge: 'bg-orange-100 dark:bg-orange-900/50 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800' },
    cancelado:  { label: 'Cancelado',  dot: 'bg-purple-600',  card: 'bg-purple-50 dark:bg-purple-900/30 border-purple-200 dark:border-purple-800 ring-purple-200/50 dark:ring-purple-900/50', badge: 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800' },
    pagado:     { label: 'Pagado',     dot: 'bg-emerald-500', card: 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800 ring-emerald-200/50 dark:ring-emerald-900/50', badge: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' },
    default:    { label: 'Pendiente',  dot: 'bg-slate-400',   card: 'bg-slate-50 dark:bg-[#1a1a1a] border-slate-200 dark:border-[#2a2a2a] ring-slate-200/50 dark:ring-[#2a2a2a]/50', badge: 'bg-slate-100 dark:bg-[#222222] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-[#333333]' },
  };

  const activeTherapists = therapists.filter(t => selectedTherapists.includes(t.id));

  const getInitials = (name) =>
    name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();

  const isToday = (d) => {
    const today = new Date();
    return d.getDate() === today.getDate() &&
           d.getMonth() === today.getMonth() &&
           d.getFullYear() === today.getFullYear();
  };

  const formatAmPm = (h) => {
    const suffix = h >= 12 ? 'PM' : 'AM';
    const display = h > 12 ? h - 12 : h === 0 ? 12 : h;
    return { display: String(display), suffix };
  };

  // Hooks at top level (must not be inside conditionals)
  const scrollContainerRef = useRef(null);
  const nowLineRef = useRef(null);
  const [dragOverCell, setDragOverCell] = useState(null);

  const now = new Date();
  const isCurrentDay = isToday(date);
  const currentMinuteOffset = ((now.getHours() + now.getMinutes() / 60) - hours[0]) * hourHeight;

  // Auto-scroll to current time on mount / date change
  useEffect(() => {
    if (scrollContainerRef.current) {
      const scrollTarget = Math.max(0, currentMinuteOffset - 120);
      scrollContainerRef.current.scrollTo({ top: scrollTarget, behavior: 'smooth' });
    }
  }, [date, view]);

  // ══════════════════════════════════════════════════════════════
  //  LOADING SKELETON — only during the very first load, preserves
  //  the grid's shape instead of collapsing it behind a spinner.
  // ══════════════════════════════════════════════════════════════
  if (loading) {
    return (
      <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-[#111111] animate-pulse">
        <div className="flex border-b border-slate-200 dark:border-slate-800" style={{ height: 60 }}>
          <div className="border-r border-slate-100 dark:border-slate-800" style={{ width: timeColumnWidth }} />
          {[0, 1, 2].map(i => (
            <div key={i} className="flex-1 flex items-center gap-3 px-4 border-r border-slate-100 dark:border-slate-800">
              <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-2.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-2 w-16 rounded bg-slate-100 dark:bg-slate-800/60" />
              </div>
            </div>
          ))}
        </div>
        <div className="flex-1 overflow-hidden">
          {hours.slice(0, 8).map((hour, idx) => (
            <div key={hour} className="flex border-b border-slate-100 dark:border-slate-800" style={{ height: hourHeight }}>
              <div className="border-r border-slate-100 dark:border-slate-800 flex items-center justify-center" style={{ width: timeColumnWidth }}>
                <div className="h-2.5 w-6 rounded bg-slate-200 dark:bg-slate-800" />
              </div>
              {[0, 1, 2].map(col => (
                <div key={col} className="flex-1 border-r border-slate-100 dark:border-slate-800 p-2">
                  {(idx + col) % 3 === 0 && <div className="h-14 rounded-md bg-slate-100 dark:bg-slate-800/70" />}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Appointment Card (day view) ──────────────────────────────
  const renderAppointmentCard = (app, { compact = false, style } = {}) => {
    const config = statusConfig[app.status] || statusConfig.default;
    const accent = app?.therapists?.color || '#6366f1';
    const showPaid = app.payment_status === 'paid' || app.payment_status === 'pagado';
    const isBlocked = app.status === 'blocked';

    return (
      <div
        key={app.id}
        draggable={!isBlocked}
        onDragStart={(e) => e.dataTransfer.setData('appointmentId', app.id)}
        onDragEnd={() => setDragOverCell(null)}
        onClick={(e) => { e.stopPropagation(); onAppointmentClick(e, app); }}
        className={`absolute inset-x-1.5 rounded-md border shadow-sm cursor-pointer overflow-hidden
          hover:shadow-md hover:ring-2 transition-all duration-150 z-[2] group ${config.card}`}
        style={{ borderLeftColor: accent, borderLeftWidth: '4px', minHeight: '30px', ...style }}
      >
        <div className="px-2.5 py-1.5 h-full flex flex-col justify-center gap-0.5">
          {isBlocked ? (
            <>
              {/* Blocked Row 1: lock icon + reason + badge */}
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <div className="flex items-center gap-1 min-w-0">
                  <Lock size={10} className="shrink-0 text-slate-500 dark:text-slate-400" />
                  <span className="text-[12px] font-semibold leading-tight truncate text-slate-700 dark:text-slate-300">
                    {app.block_reason || app.notes || 'Sin motivo'}
                  </span>
                </div>
                <span className={`shrink-0 text-[9px] leading-none px-1.5 py-0.5 rounded-full border font-semibold ${config.badge}`}>
                  {config.label}
                </span>
              </div>

              {/* Blocked Row 2: time range */}
              {!compact && (
                <div className="flex items-center gap-1 min-w-0">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">{app.time}</span>
                  {app.end_time && (
                    <>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">–</span>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">{app.end_time}</span>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Row 1: name + badge */}
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <span className="text-[12px] font-semibold leading-tight truncate text-slate-800 dark:text-slate-200">
                  {app.patient_name}
                </span>
                <span className={`shrink-0 text-[9px] leading-none px-1.5 py-0.5 rounded-full border font-semibold ${config.badge}`}>
                  {config.label}
                </span>
              </div>

              {/* Row 2: time + service + paid */}
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">{app.time}</span>
                {!compact && <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{app.service || 'Consulta'}</span>}
                {showPaid && (
                  <span className="shrink-0 inline-flex items-center gap-0.5 text-emerald-600 bg-emerald-50 border border-emerald-200 px-1.5 py-px rounded-full">
                    <DollarSign size={10} />
                    <span className="text-[10px] font-semibold">Pago</span>
                  </span>
                )}
              </div>

              {/* Row 3: therapist (only when not compact) */}
              {!compact && app?.therapists?.name && (
                <div className="flex items-center gap-1.5 min-w-0 mt-px">
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: accent }} />
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">{app.therapists.name}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  // ══════════════════════════════════════════════════════════════
  //  DAY VIEW
  // ══════════════════════════════════════════════════════════════
  if (view === 'day') {
    if (activeTherapists.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center h-full gap-3 text-slate-400 dark:text-slate-500">
          <User size={40} strokeWidth={1.5} />
          <span className="text-sm">Selecciona al menos un profesional para ver su agenda.</span>
        </div>
      );
    }

    const minGridWidth = activeTherapists.length * columnMinWidth + timeColumnWidth;
    const gridColumns = {
      gridTemplateColumns: `${timeColumnWidth}px repeat(${activeTherapists.length}, minmax(${columnMinWidth}px, 1fr))`,
    };

    return (
      <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-[#111111]">
        <div ref={scrollContainerRef} className="flex-1 overflow-auto relative">

          {/* ── Therapist Header ── */}
          <div
            className="grid border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 bg-white dark:bg-[#111111] backdrop-blur supports-[backdrop-filter]:bg-white dark:bg-[#111111]"
            style={{ minWidth: `${minGridWidth}px`, ...gridColumns }}
          >
            {/* Time-column corner */}
            <div className="border-r border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111111] sticky left-0 z-30" />

            {activeTherapists.map(therapist => {
              const color = therapist.color || '#6366f1';
              return (
                <div key={therapist.id} className="border-r border-slate-100 dark:border-slate-800 flex items-center gap-3 px-4 py-3">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-sm shrink-0"
                    style={{ backgroundColor: color }}
                  >
                    {getInitials(therapist.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 truncate leading-tight">{therapist.name}</p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-tight mt-0.5">{therapist.specialty || 'Terapeuta'}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Time Grid Body ── */}
          <div className="relative" style={{ minWidth: `${minGridWidth}px` }}>

            {/* Current-time indicator */}
            {isCurrentDay && currentMinuteOffset >= 0 && currentMinuteOffset <= hours.length * hourHeight && (
              <div
                ref={nowLineRef}
                className="absolute pointer-events-none z-20"
                style={{ top: currentMinuteOffset, left: 0, right: 0 }}
              >
                {/* Time label in the gutter */}
                <span
                  className="absolute text-[10px] font-bold text-rose-500 bg-rose-50 rounded px-1 py-px tabular-nums"
                  style={{ left: 4, top: -8 }}
                >
                  {String(now.getHours()).padStart(2, '0')}:{String(now.getMinutes()).padStart(2, '0')}
                </span>
                {/* Line */}
                <div className="absolute h-[2px] bg-rose-400/80 rounded-full" style={{ left: timeColumnWidth, right: 0 }} />
                {/* Dot */}
                <div
                  className="absolute w-2.5 h-2.5 rounded-full bg-rose-500 shadow-sm ring-2 ring-rose-200"
                  style={{ left: timeColumnWidth - 5, top: -4 }}
                />
              </div>
            )}

            {/* Hour rows */}
            {hours.map((hour, idx) => {
              const { display, suffix } = formatAmPm(hour);
              const isEven = idx % 2 === 0;

              return (
                <div
                  key={hour}
                  className="grid"
                  style={{ minHeight: `${hourHeight}px`, ...gridColumns }}
                >
                  {/* Time gutter */}
                  <div className={`border-r border-slate-100 dark:border-slate-800 flex flex-col items-center pt-1 sticky left-0 z-10
                    ${isEven ? 'bg-white dark:bg-[#111111]' : 'bg-slate-50/60 dark:bg-[#161616]'}`}>
                    <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-300 leading-none tabular-nums">{display}</span>
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium leading-none mt-0.5">{suffix}</span>
                  </div>

                  {/* Therapist columns */}
                  {activeTherapists.map(therapist => {
                    const cellApps = appointments.filter(a => {
                      if (!a.date || !a.time) return false;
                      const appDate = new Date(a.date + 'T00:00:00');
                      const isSameDate = appDate.getDate() === date.getDate() &&
                                         appDate.getMonth() === date.getMonth() &&
                                         appDate.getFullYear() === date.getFullYear();
                      const appHour = parseInt(a.time.split(':')[0], 10);
                      return isSameDate && appHour === hour && a.therapist_id === therapist.id;
                    });

                    const cellKey = `${therapist.id}-${hour}`;
                    const isDragOver = dragOverCell === cellKey;

                    return (
                      <div
                        key={cellKey}
                        className={`border-r border-slate-100 dark:border-slate-800 relative group/cell transition-colors
                          ${isDragOver ? 'bg-indigo-100/60 dark:bg-indigo-500/20 ring-2 ring-indigo-400 ring-inset' : isEven ? 'bg-white dark:bg-[#111111]' : 'bg-slate-50/40 dark:bg-[#141414]'}
                          hover:bg-indigo-50/40`}
                        onClick={(e) => onTimeClick(e, `${String(hour).padStart(2, '0')}:00`, therapist.id, date)}
                        onDragOver={(e) => { e.preventDefault(); setDragOverCell(cellKey); }}
                        onDragLeave={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget)) {
                            setDragOverCell(k => (k === cellKey ? null : k));
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverCell(null);
                          const appId = e.dataTransfer.getData('appointmentId');
                          if (appId) {
                            const targetDate = new Date(date);
                            targetDate.setHours(hour, 0, 0, 0);
                            onDrop(appId, targetDate, therapist.id);
                          }
                        }}
                      >
                        {/* Half-hour line */}
                        <div className="absolute top-1/2 left-0 right-0 border-t border-dashed border-slate-100 dark:border-slate-800 pointer-events-none" />
                        {/* Bottom border */}
                        <div className="absolute bottom-0 left-0 right-0 border-t border-slate-100 dark:border-slate-800 pointer-events-none" />

                        {/* Hover hint */}
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/cell:opacity-100 transition-opacity pointer-events-none z-[1]">
                          <span className="text-[10px] text-indigo-300 font-medium">+ Nuevo</span>
                        </div>

                        {cellApps.map(app => {
                          // Derive top offset and height in pixels from HH:MM strings.
                          // This works for all appointment types (blocked, regular, etc.)
                          // and allows cards to visually span multiple hour rows.
                          const [startH, startM] = app.time.split(':').map(Number);
                          const topPx = (startM / 60) * hourHeight;

                          let heightPx = hourHeight; // default: 1 hour
                          if (app.end_time) {
                            const [endH, endM] = app.end_time.split(':').map(Number);
                            const durationMin = (endH * 60 + endM) - (startH * 60 + startM);
                            heightPx = Math.max(durationMin / 60, 0.5) * hourHeight;
                          } else if (app.start_time) {
                            // Fallback: ISO datetime pair
                            const start = new Date(app.start_time);
                            const end = new Date(app.end_time);
                            const durationMin = (end - start) / (1000 * 60);
                            heightPx = Math.max(durationMin / 60, 0.5) * hourHeight;
                          }

                          return renderAppointmentCard(app, {
                            compact: false,
                            style: { top: topPx, height: heightPx, zIndex: 3 },
                          });
                        })}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════
  //  WEEK VIEW  — full-height columns with overlap detection
  // ══════════════════════════════════════════════════════════════
  if (view === 'week') {
    const startOfWeek = new Date(date);
    const dow = startOfWeek.getDay();
    startOfWeek.setDate(startOfWeek.getDate() - dow + (dow === 0 ? -6 : 1));

    const weekDays = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(startOfWeek);
      d.setDate(d.getDate() + i);
      return d;
    });

    const isCurrentWeek = weekDays.some(d => isToday(d));
    const totalHeight = hours.length * hourHeight;
    const dayStart = hours[0] * 60; // minutes from midnight to first displayed hour

    // Convert "HH:MM" to total minutes from midnight
    const toMin = (t) => {
      if (!t) return 0;
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    };

    // Get all appointments for a given day
    const getAppsForDay = (d) =>
      appointments.filter(a => {
        if (!a.date || !a.time) return false;
        const ad = new Date(a.date + 'T00:00:00');
        return (
          ad.getDate() === d.getDate() &&
          ad.getMonth() === d.getMonth() &&
          ad.getFullYear() === d.getFullYear() &&
          selectedTherapists.includes(a.therapist_id)
        );
      });

    // Assign side-by-side columns to overlapping appointments
    const layoutApps = (apps) => {
      if (!apps.length) return [];

      const items = apps
        .map(app => ({
          app,
          start: toMin(app.time),
          end: app.end_time ? toMin(app.end_time) : toMin(app.time) + 60,
          col: 0,
          totalCols: 1,
        }))
        .sort((a, b) => a.start - b.start || a.end - b.end);

      // Greedy column assignment
      const colEnds = [];
      items.forEach(item => {
        const col = colEnds.findIndex(end => end <= item.start);
        if (col === -1) { item.col = colEnds.length; colEnds.push(item.end); }
        else { item.col = col; colEnds[col] = Math.max(colEnds[col], item.end); }
      });

      // Propagate totalCols within each overlap group
      items.forEach(item => {
        const overlaps = items.filter(o => o !== item && o.start < item.end && o.end > item.start);
        if (overlaps.length) {
          const groupCols = Math.max(item.col, ...overlaps.map(o => o.col)) + 1;
          item.totalCols = groupCols;
          overlaps.forEach(o => { o.totalCols = Math.max(o.totalCols, groupCols); });
        }
      });

      return items;
    };

    return (
      <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-[#111111]">
        <div ref={scrollContainerRef} className="flex-1 overflow-auto relative">

          {/* ── Day Header ── */}
          <div className="flex border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 bg-white dark:bg-[#111111] backdrop-blur min-w-max">
            <div className="flex-shrink-0 border-r border-slate-100 dark:border-slate-800 sticky left-0 z-30 bg-white dark:bg-[#111111]" style={{ width: timeColumnWidth }} />
            {weekDays.map(d => {
              const today = isToday(d);
              return (
                <div key={d.toISOString()}
                  className={`flex-1 py-2.5 px-2 border-r border-slate-100 dark:border-slate-800 text-center ${today ? 'bg-indigo-50/60 dark:bg-indigo-500/10' : ''}`}
                  style={{ minWidth: weekColumnMinWidth }}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                    {d.toLocaleDateString('es-ES', { weekday: 'short' })}
                  </div>
                  <div className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold ${today ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-700 dark:text-slate-300'}`}>
                    {d.getDate()}
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Grid body: single full-height layout ── */}
          <div className="flex min-w-max relative" style={{ height: totalHeight }}>

            {/* Time gutter */}
            <div className="flex-shrink-0 sticky left-0 z-10" style={{ width: timeColumnWidth }}>
              {hours.map((hour, idx) => {
                const { display, suffix } = formatAmPm(hour);
                const isEven = idx % 2 === 0;
                return (
                  <div key={hour}
                    className={`flex flex-col items-center pt-1 border-r border-b border-slate-100 dark:border-slate-800 ${isEven ? 'bg-white dark:bg-[#111111]' : 'bg-slate-50/60 dark:bg-[#161616]'}`}
                    style={{ height: hourHeight }}
                  >
                    <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-300 leading-none tabular-nums">{display}</span>
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium leading-none mt-0.5">{suffix}</span>
                  </div>
                );
              })}
            </div>

            {/* Day columns — relative wrapper for the now-line */}
            <div className="relative flex flex-1">

              {/* Current-time indicator */}
              {isCurrentWeek && currentMinuteOffset >= 0 && currentMinuteOffset <= totalHeight && (
                <div className="absolute pointer-events-none z-20 left-0 right-0" style={{ top: currentMinuteOffset }}>
                  <div className="absolute h-[2px] bg-rose-400/80 rounded-full left-0 right-0" />
                  <div className="absolute w-2.5 h-2.5 rounded-full bg-rose-500 shadow-sm ring-2 ring-rose-200" style={{ left: -5, top: -4 }} />
                </div>
              )}

              {weekDays.map(d => {
                const today = isToday(d);
                const laid = layoutApps(getAppsForDay(d));

                return (
                  <div key={d.toISOString()} className="flex-1 relative border-r border-slate-100 dark:border-slate-800" style={{ minWidth: weekColumnMinWidth }}>

                    {/* Hour rows (background + click areas) */}
                    {hours.map((hour, idx) => {
                      const isEven = idx % 2 === 0;
                      const cellKey = `${d.getTime()}-${hour}`;
                      const isDragOver = dragOverCell === cellKey;
                      return (
                        <div key={hour}
                          className={`absolute left-0 right-0 border-b border-slate-100 dark:border-slate-800 group/cell cursor-pointer transition-colors
                            ${isDragOver ? 'bg-indigo-100/60 dark:bg-indigo-500/20 ring-2 ring-indigo-400 ring-inset' : today ? 'bg-indigo-50/20 dark:bg-indigo-500/5' : isEven ? 'bg-white dark:bg-[#111111]' : 'bg-slate-50/40 dark:bg-[#141414]'}
                            hover:bg-indigo-50/50 dark:hover:bg-[#1e1e1e]`}
                          style={{ top: idx * hourHeight, height: hourHeight }}
                          onClick={(e) => onTimeClick(e, `${String(hour).padStart(2, '0')}:00`, selectedTherapists[0], d)}
                          onDragOver={(e) => { e.preventDefault(); setDragOverCell(cellKey); }}
                          onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget)) {
                              setDragOverCell(k => (k === cellKey ? null : k));
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOverCell(null);
                            const appId = e.dataTransfer.getData('appointmentId');
                            if (appId) {
                              const td = new Date(d);
                              td.setHours(hour, 0, 0, 0);
                              onDrop(appId, td, selectedTherapists[0]);
                            }
                          }}
                        >
                          <div className="absolute top-1/2 left-0 right-0 border-t border-dashed border-slate-100 dark:border-slate-800 pointer-events-none" />
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/cell:opacity-100 transition-opacity pointer-events-none">
                            <span className="text-[10px] text-indigo-300 font-medium">+ Nuevo</span>
                          </div>
                        </div>
                      );
                    })}

                    {/* Appointments — positioned by actual time, side-by-side when overlapping */}
                    {laid.map(({ app, start, end, col, totalCols }) => {
                      const topPx    = (start - dayStart) / 60 * hourHeight;
                      const heightPx = Math.max((end - start) / 60 * hourHeight, hourHeight * 0.4);
                      const leftPct  = (col / totalCols) * 100;
                      const widthPct = (1 / totalCols) * 100;
                      return renderAppointmentCard(app, {
                        compact: true,
                        style: {
                          top: topPx,
                          height: heightPx,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                          right: 'auto',
                          zIndex: 4,
                        },
                      });
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}