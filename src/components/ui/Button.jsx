import clsx from 'clsx'

const variants = {
  primary:
    'bg-brand-500 hover:bg-brand-600 active:bg-brand-700 text-white shadow-soft',
  secondary:
    'bg-slate-100 hover:bg-slate-200 text-slate-900 ' +
    'dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-100',
  ghost:
    'bg-transparent hover:bg-slate-100 text-slate-700 ' +
    'dark:hover:bg-slate-800 dark:text-slate-300',
  danger:
    'bg-expense hover:bg-red-600 active:bg-red-700 text-white shadow-soft',
  income:
    'bg-income hover:bg-emerald-600 active:bg-emerald-700 text-white shadow-soft',
}

const sizes = {
  xs: 'h-6 px-2 text-xs rounded-md',
  sm: 'h-8 px-3 text-sm rounded-lg',
  md: 'h-10 px-4 text-sm rounded-xl',
  lg: 'h-12 px-5 text-base rounded-xl',
}

export const Button = ({
  variant = 'primary',
  size = 'md',
  block = false,
  className,
  children,
  leftIcon,
  rightIcon,
  ...props
}) => (
  <button
    className={clsx(
      'inline-flex items-center justify-center gap-2 font-medium transition',
      'disabled:opacity-50 disabled:cursor-not-allowed select-none',
      variants[variant],
      sizes[size],
      block && 'w-full',
      className
    )}
    {...props}
  >
    {leftIcon}
    {children}
    {rightIcon}
  </button>
)

export default Button
