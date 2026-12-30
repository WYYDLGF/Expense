import { Modal } from './Modal'
import Button from './Button'

export const ConfirmDialog = ({
  open,
  onClose,
  onConfirm,
  title = '请确认',
  message = '此操作无法撤销，是否继续？',
  confirmText = '确定',
  cancelText = '取消',
  variant = 'danger',
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    footer={
      <>
        <Button variant="secondary" onClick={onClose}>
          {cancelText}
        </Button>
        <Button variant={variant} onClick={onConfirm}>
          {confirmText}
        </Button>
      </>
    }
  >
    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
  </Modal>
)

export default ConfirmDialog
