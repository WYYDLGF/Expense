import { useEffect, useState } from 'react'
import useCurrencyStore from '@/store/useCurrencyStore'
import { sortedCurrencies, activeCurrencies, validateCurrencyEntry, currencyRateToCny } from '@/lib/currencies'
import { Card } from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import Input from '@/components/ui/Input'
import MoreMenu from '@/components/ui/MoreMenu'
import { Coins, Plus } from 'lucide-react'

export default function CurrencyManager() {
  const currencies = useCurrencyStore((s) => s.currencies)
  const addCurrency = useCurrencyStore((s) => s.addCurrency)
  const updateCurrency = useCurrencyStore((s) => s.updateCurrency)
  const archiveCurrency = useCurrencyStore((s) => s.archiveCurrency)
  const restoreCurrency = useCurrencyStore((s) => s.restoreCurrency)
  const reorderCurrencies = useCurrencyStore((s) => s.reorderCurrencies)

  const [modal, setModal] = useState(null)
  const [f, setF] = useState({ code: '', name: '', symbol: '', decimals: 2, rateToCny: '1' })
  const [err, setErr] = useState('')

  const sorted = sortedCurrencies(currencies)
  const active = activeCurrencies(currencies)

  useEffect(() => {
    if (!modal) return
    setErr('')
    if (modal.mode === 'edit' && modal.entry) {
      setF({
        code: modal.entry.code,
        name: modal.entry.name,
        symbol: modal.entry.symbol || '',
        decimals: modal.entry.decimals ?? 2,
        rateToCny: String(currencyRateToCny(currencies, modal.entry.code)),
      })
    } else {
      setF({ code: '', name: '', symbol: '', decimals: 2, rateToCny: '1' })
    }
  }, [modal])

  const submit = () => {
    const v = validateCurrencyEntry(f, currencies, { ignoreId: modal?.entry?.id })
    if (!v.ok) return setErr(v.message)
    const rateToCny = f.code === 'CNY' ? 1 : Number(f.rateToCny)
    if (!Number.isFinite(rateToCny) || rateToCny <= 0) return setErr('兑人民币汇率必须大于 0')
    if (modal.mode === 'edit') {
      updateCurrency(modal.entry.id, { name: f.name, symbol: f.symbol, decimals: Number(f.decimals), rateToCny })
    } else {
      addCurrency({ code: f.code, name: f.name, symbol: f.symbol, decimals: Number(f.decimals), rateToCny })
    }
    setModal(null)
  }

  const move = (index, delta) => {
    const ids = sorted.map((c) => c.id)
    const target = index + delta
    if (target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    reorderCurrencies(ids)
  }

  return (
    <div className="space-y-4">
      {/* 币种字典列表 */}
      <Card>
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">币种字典</h3>
            <p className="text-xs text-slate-400 dark:text-slate-500">共 {active.length} 个币种，归档后新建账户时不再提供</p>
          </div>
          <Button
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => setModal({ mode: 'create', entry: null })}
          >
            新增币种
          </Button>
        </div>

        {sorted.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">暂无币种</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-700 -mx-3">
            {sorted.map((c, i) => {
              const rate = currencyRateToCny(currencies, c.code)
              return (
                <div
                  key={c.id}
                  className="flex items-center gap-2 px-3 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/40 transition"
                  onClick={() => setModal({ mode: 'edit', entry: c })}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {c.name}
                      <span className="text-slate-400 dark:text-slate-500 ml-1">{c.code}</span>
                      <span className="text-slate-400 dark:text-slate-500 ml-1">{c.symbol}</span>
                      {c.decimals !== 2 && (
                        <span className="text-xs text-slate-400 ml-1">{c.decimals} 位小数</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                      币种代码：{c.code}
                      {c.code !== 'CNY' && (
                        <span className={`ml-2 ${rate > 0 ? '' : 'text-amber-600 dark:text-amber-400'}`}>
                          {rate > 0 ? `兑人民币 ${rate}` : '汇率未设置'}
                        </span>
                      )}
                      {c.archived && (
                        <span className="ml-2 inline-block text-amber-600 dark:text-amber-400">已归档</span>
                      )}
                    </p>
                  </div>
                  <MoreMenu
                    items={[
                      { key: 'up', label: '上移', disabled: i === 0, onClick: () => move(i, -1) },
                      { key: 'down', label: '下移', disabled: i === sorted.length - 1, onClick: () => move(i, 1) },
                      { key: 'edit', label: '编辑', onClick: () => setModal({ mode: 'edit', entry: c }) },
                      {
                        key: 'archive',
                        label: c.archived ? '取消归档' : '归档',
                        onClick: () => (c.archived ? restoreCurrency(c.id) : archiveCurrency(c.id)),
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
        title={modal?.mode === 'edit' ? '编辑币种' : '新增币种'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>
              取消
            </Button>
            <Button
              onClick={submit}
              disabled={modal?.mode !== 'edit' && (!f.code.trim() || !f.name.trim())}
            >
              {modal?.mode === 'edit' ? '保存' : '新增'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">代码</label>
            <Input
              value={f.code}
              disabled={modal?.mode === 'edit'}
              onChange={(e) => setF({ ...f, code: e.target.value.trim().toUpperCase() })}
              placeholder="如 CNY、HKD"
              maxLength={4}
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">名称</label>
            <Input
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
              placeholder="如 人民币"
              maxLength={20}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">符号</label>
              <Input
                value={f.symbol}
                onChange={(e) => setF({ ...f, symbol: e.target.value })}
                placeholder="¥"
                maxLength={4}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">小数位数</label>
              <Input
                type="number"
                min="0"
                max="4"
                value={f.decimals}
                onChange={(e) => setF({ ...f, decimals: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">兑人民币汇率（1 本币 = ? 人民币）</label>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              value={f.rateToCny}
              onChange={(e) => setF({ ...f, rateToCny: e.target.value })}
              disabled={String(f.code).toUpperCase() === 'CNY'}
              placeholder="如 7.1（USD）"
            />
            <p className="text-[11px] text-slate-400 mt-0.5">
              {String(f.code).toUpperCase() === 'CNY'
                ? '人民币无需设置汇率'
                : '用于资产池总额折合人民币，留空或为 0 时不计入总额'}
            </p>
          </div>
          {err && <p className="text-xs text-expense dark:text-red-400">{err}</p>}
        </div>
      </Modal>
    </div>
  )
}
