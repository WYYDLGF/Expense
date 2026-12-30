import clsx from 'clsx'
import { forwardRef } from 'react'

export const Input = forwardRef(function Input(
  { className, leftIcon, rightIcon, ...props },
  ref
) {
  if (leftIcon || rightIcon) {
    return (
      <div className="relative">
        {leftIcon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
            {leftIcon}
          </div>
        )}
        <input
          ref={ref}
          className={clsx(
            'input-base',
            leftIcon && 'pl-9',
            rightIcon && 'pr-9',
            className
          )}
          {...props}
        />
        {rightIcon && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
            {rightIcon}
          </div>
        )}
      </div>
    )
  }
  return <input ref={ref} className={clsx('input-base', className)} {...props} />
})

export default Input
