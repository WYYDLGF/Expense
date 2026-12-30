import clsx from 'clsx'

export const Empty = ({ icon, title, description, action, className }) => (
  <div className={clsx('flex flex-col items-center justify-center py-12 text-center', className)}>
    {icon && <div className="mb-3 text-slate-300 dark:text-slate-600">{icon}</div>}
    <h4 className="text-base font-medium text-slate-700 dark:text-slate-200">{title}</h4>
    {description && (
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-xs">{description}</p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
)

export default Empty
