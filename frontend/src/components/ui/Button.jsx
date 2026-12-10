const VARIANT_CLASSES = {
  primary:
    'bg-indigo-600 text-white shadow-xs hover:bg-indigo-700 focus-visible:outline-indigo-600',
  secondary:
    'border border-slate-200 bg-white text-slate-700 shadow-xs hover:bg-slate-50 focus-visible:outline-indigo-600',
  ghost:
    'text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-indigo-600',
  danger:
    'bg-rose-600 text-white shadow-xs hover:bg-rose-700 focus-visible:outline-rose-600',
}

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2 text-sm gap-2',
  lg: 'px-5 py-2.5 text-sm gap-2',
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  disabled = false,
  ...props
}) {
  const variantCls = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
  const sizeCls = SIZE_CLASSES[size] || SIZE_CLASSES.md

  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${variantCls} ${sizeCls} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
