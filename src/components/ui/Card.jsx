import clsx from 'clsx'

export const Card = ({ as: Tag = 'div', className, children, ...props }) => (
  <Tag className={clsx('card p-4', className)} {...props}>
    {children}
  </Tag>
)

export const CardHeader = ({ title, action, className }) => (
  <div className={clsx('flex items-center justify-between mb-3', className)}>
    <h3 className="text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100">{title}</h3>
    {action}
  </div>
)

export default Card
