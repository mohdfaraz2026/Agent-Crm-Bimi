const SAL_CLASS_MAP = {
  'sal-header': 'mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center',
  'sal-header-left': 'flex w-full flex-wrap items-start gap-2.5 md:w-auto md:flex-nowrap md:items-center md:gap-3',
  'sal-header-right': 'flex w-full items-center gap-2 md:w-auto',
  'sal-back-btn': 'flex items-center rounded-lg border border-gray-200 bg-white p-2 transition hover:bg-gray-100',
  'sal-title': 'text-xl font-bold text-gray-900 md:text-2xl',
  'sal-subtitle': 'mt-0.5 text-sm text-gray-500',
  'sal-count': 'ml-auto rounded-full bg-indigo-50 px-3 py-1 text-sm font-bold text-indigo-700 md:ml-0',
  'sal-search-wrap': 'relative w-full md:w-[260px]',
  'sal-search-icon': 'pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400',
  'sal-search-input': 'h-10 w-full rounded-lg border border-gray-200 bg-gray-50 py-2 pl-9 pr-8 text-sm outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-200/40',
  'sal-search-clear': 'absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600',
  'sal-refresh-btn': 'flex h-10 min-w-10 items-center justify-center rounded-lg border border-gray-200 bg-white p-2 transition hover:bg-gray-100 disabled:opacity-50',
  'sal-loading': 'flex justify-center py-20',
  'sal-spinner': 'h-12 w-12 animate-spin rounded-full border-[3px] border-gray-200 border-t-indigo-600',
  'sal-empty': 'rounded-2xl border border-gray-200 bg-white px-8 py-16 text-center [&>h3]:mb-2 [&>h3]:text-xl [&>h3]:font-bold [&>h3]:text-gray-900 [&>p]:text-gray-500',
  'sal-empty-icon': 'mx-auto mb-4 text-gray-300',
  'sal-table-wrap': 'overflow-x-auto overflow-y-visible rounded-xl border border-gray-200 bg-white shadow-sm',
  'sal-table': "w-full min-w-[980px] border-collapse text-[0.8rem] md:min-w-0 md:text-sm [&_thead]:bg-slate-50 [&_th]:whitespace-nowrap [&_th]:border-b [&_th]:border-slate-200 [&_th]:px-3 [&_th]:py-2.5 md:[&_th]:px-4 md:[&_th]:py-3 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-[0.05em] [&_th]:text-slate-500 [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-3 [&_td]:py-2.5 md:[&_td]:px-4 md:[&_td]:py-3 [&_td]:align-middle [&_td]:text-sm [&_td]:text-gray-700",
  'sal-row': 'transition hover:bg-slate-50',
  'sal-sn': 'text-[0.8rem] font-medium text-gray-400',
  'sal-app-link': 'whitespace-nowrap bg-transparent text-[0.85rem] font-semibold text-indigo-700 transition hover:text-indigo-900 hover:underline',
  'sal-program-cell': 'max-w-[220px]',
  'sal-program-name': 'truncate whitespace-nowrap text-[0.85rem] font-semibold text-gray-900',
  'sal-university-name': 'truncate whitespace-nowrap text-[0.78rem] text-gray-500',
  'sal-badge': 'inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-transparent px-2.5 py-1 text-xs font-semibold',
  'sal-badge-clickable': 'cursor-pointer transition hover:opacity-90 hover:shadow',
  'sal-badge-amber': 'border-amber-200 bg-amber-50 text-amber-800',
  'sal-badge-emerald': 'border-emerald-200 bg-emerald-50 text-emerald-800',
  'sal-badge-red': 'border-red-200 bg-red-50 text-red-800',
  'sal-badge-indigo': 'border-indigo-200 bg-indigo-50 text-indigo-800',
  'sal-badge-gray': 'border-gray-200 bg-gray-100 text-gray-500',
  'sal-date': 'whitespace-nowrap text-[0.8rem] text-gray-500',
  'sal-mail-btn': 'inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[0.78rem] font-medium text-indigo-700 transition hover:bg-indigo-100',
  'sal-delete-btn': 'inline-flex items-center rounded-md border border-red-200 bg-red-50 p-1.5 text-red-600 transition hover:bg-red-100',
  'sal-modal-overlay': 'fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[4px]',
  'sal-modal': 'max-h-[90vh] w-full max-w-[420px] overflow-y-auto rounded-xl bg-white shadow-[0_20px_60px_rgba(0,0,0,0.2)]',
  'sal-modal-wide': 'max-w-[520px]',
  'sal-modal-large': 'max-w-[640px]',
  'sal-modal-header': 'flex items-center gap-2 border-b border-slate-100 px-5 py-4 text-gray-900 [&>h3]:flex-1 [&>h3]:text-base [&>h3]:font-bold',
  'sal-modal-close': 'rounded-md p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700',
  'sal-modal-body': 'p-5',
  'sal-modal-footer': 'flex justify-end gap-2 border-t border-slate-100 px-5 py-4',
  'sal-status-options': 'flex gap-2',
  'sal-status-option': 'flex flex-1 items-center justify-center gap-1.5 rounded-lg border-2 border-solid px-3 py-3 text-sm font-semibold transition',
  'sal-stage-grid': 'grid grid-cols-2 gap-2 md:grid-cols-3',
  'sal-stage-option': 'relative flex items-center gap-2 rounded-lg border-2 border-gray-200 bg-white px-3 py-2.5 text-[0.8rem] font-medium text-gray-700 transition hover:border-indigo-300 hover:bg-violet-50',
  'sal-stage-active': '!border-indigo-600 !bg-indigo-50 !text-indigo-700',
  'sal-stage-disabled': 'cursor-not-allowed !border-gray-100 !bg-gray-50 !text-gray-300 opacity-65 hover:!border-gray-100 hover:!bg-gray-50 [&_.sal-stage-num]:bg-gray-200 [&_.sal-stage-num]:text-gray-300',
  'sal-stage-num': 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[0.7rem] font-bold text-gray-500',
  'sal-stage-label': 'flex-1 text-left',
  'sal-stage-check': 'shrink-0 text-indigo-600',
  'sal-mail-header': '[background:linear-gradient(135deg,#4338ca_0%,#6366f1_100%)] !border-none text-white [&_.sal-modal-close]:text-white/70 [&_.sal-modal-close:hover]:bg-white/10 [&_.sal-modal-close:hover]:text-white',
  'sal-mail-body': 'flex flex-col gap-4',
  'sal-mail-grid': 'grid grid-cols-1 gap-3 md:grid-cols-2',
  'sal-mail-field': "flex flex-col gap-1 [&>label]:text-xs [&>label]:font-semibold [&>label]:uppercase [&>label]:tracking-[0.03em] [&>label]:text-slate-500 [&>input]:rounded-md [&>input]:border [&>input]:border-slate-200 [&>input]:px-3 [&>input]:py-2 [&>input]:text-sm [&>input]:outline-none [&>input]:transition [&>textarea]:rounded-md [&>textarea]:border [&>textarea]:border-slate-200 [&>textarea]:px-3 [&>textarea]:py-2 [&>textarea]:text-sm [&>textarea]:outline-none [&>textarea]:transition [&>textarea]:resize-y [&>input:focus]:border-indigo-400 [&>input:focus]:ring-4 [&>input:focus]:ring-indigo-200/40 [&>textarea:focus]:border-indigo-400 [&>textarea:focus]:ring-4 [&>textarea:focus]:ring-indigo-200/40",
  'sal-mail-full': 'md:col-span-2',
  'sal-mail-docs': 'rounded-lg border border-slate-200 bg-slate-50 p-3',
  'sal-doc-list': 'flex flex-col gap-1.5',
  'sal-doc-item': "flex cursor-pointer items-center gap-2 rounded-md border border-gray-200 bg-white px-3 py-2 text-[0.8rem] transition hover:border-indigo-300 [&_input[type='checkbox']]:h-4 [&_input[type='checkbox']]:w-4 [&_input[type='checkbox']]:accent-indigo-600",
  'sal-doc-selected': 'border-indigo-600 bg-indigo-50',
  'sal-btn-primary': 'rounded-md bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50',
  'sal-btn-secondary': 'rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50',
  'sal-btn-send': 'inline-flex items-center gap-1.5 rounded-md bg-gradient-to-br from-indigo-700 to-indigo-500 px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50'
};

export const tw = (...classValues) =>
  classValues
    .flatMap((value) => {
      if (!value) return [];
      if (typeof value === 'string') return value.trim().split(/\s+/);
      return String(value).trim().split(/\s+/);
    })
    .filter(Boolean)
    .map((token) => SAL_CLASS_MAP[token] || token)
    .join(' ');

export default tw;
