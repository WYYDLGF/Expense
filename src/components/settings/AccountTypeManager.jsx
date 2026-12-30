import { useEffect, useState } from 'react'
import useAssetAccountTypeStore from '@/store/useAssetAccountTypeStore'
import useAssetStore from '@/store/useAssetStore'
import { sortedTypes, validateAccountTypeEntry } from '@/lib/assetAccountTypes'
import { Card } from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import Input from '@/components/ui/Input'
import MoreMenu from '@/components/ui/MoreMenu'
import { Plus } from 'lucide-react'

export default function AccountTypeManager() {
  const types = useAssetAccountTypeStore((s) => s.types)
  const addType = useAssetAccountTypeStore((s) => s.addType)
  const updateType = useAssetAccountTypeStore((s) => s.updateType)
  const archiveType = useAssetAccountTypeStore((s) => s.archiveType)
  const restoreType = useAssetAccountTypeStore((s) => s.restoreType)
  const reorderTypes = useAssetAccountTypeStore((s) => s.reorderTypes)
  const assets = useAssetStore((s) => s.assets)

  const [modal, setModal] = useState(null)
  const [f, setF] = useState({ name: '', description: '' })
  const [err, setErr] = useState('')

  const sorted = sortedTypes(types)
  const active = sorted.filter((t) => !t.archived)
  const countById = {}
  ;(assets || []).forEach((a) => {
    const t = a.type || 'other'
    countById[t] = (countById[t] || 0) + 1
  })

  useEffect(() => {
    if (!modal) return
    setErr('')
    if (modal.mode === 'edit' && modal.entry) {
      setF({ name: modal.entry.name, description: modal.entry.description || '' })
    } else {
      setF({ name: '', description: '' })
    }
  }, [modal])

  const submit = () => {
    const v = validateAccountTypeEntry(f, types, { ignoreId: modal?.entry?.id })
    if (!v.ok) return setErr(v.message)
    if (modal.mode === 'edit') {
      updateType(modal.entry.id, { name: f.name, description: f.description })
    } else {
      addType({ name: f.name, description: f.description })
    }
    setModal(null)
  }

  const move = (index, delta) => {
    const ids = sorted.map((t) => t.id)
    const target = index + delta
    if (target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    reorderTypes(ids)
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">账户类型字典</h3>
            <p className="text-xs text-slate-400 dark:text-slate-500">共 {active.length} 个类型管理资产账户的种类</p>
          </div>
          <Button
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => setModal({ mode: 'create', entry: null })}
          >
            新增类型
          </Button>
        </div>

        {sorted.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">暂无账户类型</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-700 -mx-3">
            {sorted.map((t, i) => {
              const cnt = countById[t.id] || 0
              return (
                <div
                  key={t.id}
                  className="flex items-center gap-2 px-3 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/40 transition"
                  onClick={() => setModal({ mode: 'edit', entry: t })}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {t.name}
                      {t.archived && (
                        <span className="ml-2 inline-block text-amber-600 dark:text-amber-400">已归档</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                      {t.description || '暂无说明'}
                      <span className="ml-2">使用 {cnt} 个账户</span>
                    </p>
                  </div>
                  <MoreMenu
                    items={[
                      { key: 'up', label: '上移', disabled: i === 0, onClick: () => move(i, -1) },
                      { key: 'down', label: '下移', disabled: i === sorted.length - 1, onClick: () => move(i, 1) },
                      { key: 'edit', label: '编辑', onClick: () => setModal({ mode: 'edit', entry: t }) },
                      {
                        key: 'archive',
                        label: t.archived ? '取消归档' : '归档',
                        onClick: () => (t.archived ? restoreType(t.id) : archiveType(t.id)),
                      },
                    ]}
                  />
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {/* 新增/编辑 Modal */}
      <Modal
        open={!!modal}
        onClose={() => setModal(null)}
        title={modal?.mode === 'edit' ? '编辑账户类型' : '新增账户类型'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>
              取消
            </Button>
            <Button onClick={submit} disabled={modal?.mode !== 'edit' && !f.name.trim()}>
              {modal?.mode === 'edit' ? '保存' : '新增'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">名称</label>
            <Input
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
              placeholder="如 银行卡"
              maxLength={10}
              autoFocus
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">说明</label>
            <Input
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
              placeholder="简要描述（可选）"
              maxLength={50}
            />
          </div>
          {err && <p className="text-xs text-expense dark:text-red-400">{err}</p>}
        </div>
      </Modal>
    </div>
  )
}