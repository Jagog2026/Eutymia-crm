import React from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Plus, Home } from 'lucide-react';

export default function AgendaHeader({
  currentDate,
  onPrev,
  onNext,
  onToday,
  onRefresh,
  onNewAppointment,
  view,
  setView,
  selectedTherapistName,
  refreshing = false,
  realtimeStatus,
}) {
  const isLive = realtimeStatus === 'SUBSCRIBED';
  const formatDate = (date) => {
    return date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  return (
    <div className="px-4 py-3 border-b border-slate-200 dark:border-[#222222] bg-white dark:bg-[#111111] sticky top-0 z-30 shadow-sm dark:shadow-none">
      <div className="flex flex-col lg:flex-row gap-2 md:gap-3 lg:items-center lg:justify-between w-full">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 capitalize leading-tight">{formatDate(currentDate)}</h2>

            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              {selectedTherapistName && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-800 dark:text-teal-300 px-2 py-0.5 text-xs font-semibold border border-teal-100 dark:border-teal-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-500 dark:bg-teal-400"></span>
                  {selectedTherapistName}
                </span>
              )}
              <span
                title={isLive ? 'Sincronización en tiempo real activa' : 'Sin sincronización en tiempo real — usa el botón de actualizar'}
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold border ${
                  isLive
                    ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-100 dark:border-emerald-800'
                    : 'bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isLive ? 'bg-emerald-500 dark:bg-emerald-400 animate-pulse' : 'bg-slate-400 dark:bg-slate-500'}`}></span>
                {isLive ? 'En vivo' : 'Manual'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:items-center sm:justify-start lg:justify-end w-full">
          <div className="flex items-center gap-2 justify-start lg:justify-end w-full sm:w-auto">
            <div className="flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111111] shadow-sm overflow-hidden">
              <button onClick={onPrev} className="px-3 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors" title="Día anterior (←)">
                <ChevronLeft size={18} />
              </button>
              <div className="h-8 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true"></div>
              <button onClick={onNext} className="px-3 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors" title="Día siguiente (→)">
                <ChevronRight size={18} />
              </button>
            </div>

            <button
              onClick={onToday}
              title="Hoy (T)"
              className="px-4 py-2 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold shadow-sm hover:bg-slate-800 transition-colors"
            >
              Hoy
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-start lg:justify-end w-full sm:w-auto">
            <div className="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111111] shadow-sm">
              <button
                onClick={() => setView('day')}
                className={`px-3 py-2 text-sm font-medium rounded-full transition-colors ${view === 'day' ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              >
                Día
              </button>
              <button
                onClick={() => setView('week')}
                className={`px-3 py-2 text-sm font-medium rounded-full transition-colors ${view === 'week' ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              >
                Semana
              </button>
            </div>

            <button onClick={onRefresh} className="p-2 rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800" title="Actualizar">
              <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
            </button>

            <button
              onClick={() => onNewAppointment()}
              title="Nueva cita (N)"
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white rounded-full font-semibold shadow-sm transition-colors whitespace-nowrap"
            >
              <Plus size={18} />
              <span>Nueva cita</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}