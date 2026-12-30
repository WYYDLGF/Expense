import { useRef, useState } from 'react'
import {
  Sun, Moon, Monitor, Download, Upload, Trash2, Sparkles, FileSpreadsheet, FileJson,
  History, RotateCcw, FolderDown, ChevronRight, ArrowLeft,
  Tags, Coins, Landmark, Info, Users, Database,
} from 'lucide-react'
import { Card } from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import useSettingsStore from '@/store/useSettingsStore'
import useTransactionStore from '@/store/useTransactionStore'
import useCategoryStore from '@/store/useCategoryStore'
import useBudgetStore from '@/store/useBudgetStore'
import useAssetStore from '@/store/useAssetStore'
import useSnapshotStore from '@/store/useSnapshotStore'
import usePoolStore from '@/store/usePoolStore'
import useAllocationStore from '@/store/useAllocationStore'
import useCurrencyStore from '@/store/useCurrencyStore'
import useAssetAccountTypeStore from '@/store/useAssetAccountTypeStore'
import { exportAll, importAll } from '@/lib/exportImport'
import { exportAssetsToExcel, exportAssetChangesToExcel, exportBudgetToExcel } from '@/lib/excel'
import { clearAll } from '@/lib/storage'
import { getBackups, deleteBackup, restoreBackup, downloadBackup, saveBackupToProject, MAX_BACKUPS } from '@/lib/autoBackup'
import { CURRENT_MONTH, MONTH_LABEL, formatDateTime } from '@/lib/date'
import { buildDefaultCurrencies, activeCurrencies } from '@/lib/currencies'
import { buildDefaultAccountTypes, activeTypes } from '@/lib/assetAccountTypes'
import { CategoryManager } from '@/components/category/CategoryManager'
import { BudgetPanel } from '@/components/budget/BudgetPanel'
import { ExcelImportDialog } from '@/components/transaction/ExcelImportDialog'
import { ExcelExportDialog } from '@/components/transaction/ExcelExportDialog'
import CurrencyManager from '@/components/settings/CurrencyManager'
import AccountTypeManager from '@/components/settings/AccountTypeManager'
import useAssetChangeStore from '@/store/useAssetChangeStore'
import HouseholdSharing from '@/components/settings/HouseholdSharing'

const THEMES = [
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'dark', label: '深色', icon: Moon },
  { value: 'system', label: '跟随系统', icon: Monitor },
]

function SettingsRow({ icon, title, desc, onClick, active, danger }) {
  const Icon = icon
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition rounded-xl ${
        active
          ? 'bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-100'
          : 'hover:bg-stone-50 dark:hover:bg-slate-800/60'
      }`}
    >
      <span className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${
        active
          ? 'bg-brand-600 text-white'
          : danger
            ? 'bg-rose-50 dark:bg-rose-500/15 text-expense'
            : 'bg-stone-100 dark:bg-slate-800 text-stone-500 dark:text-slate-400'
      }`}>
        <Icon className="w-4 h-4" />
      </span>
      <span className="flex-1 min-w-0">
        <span className={`block text-sm font-medium truncate ${danger ? 'text-expense' : active ? 'text-brand-700 dark:text-brand-100' : 'text-stone-700 dark:text-slate-200'}`}>
          {title}
        </span>
        {desc && (
          <span className="block text-[11px] text-stone-400 dark:text-slate-500 truncate mt-0.5">{desc}</span>
        )}
      </span>
      <ChevronRight className={`w-4 h-4 shrink-0 ${active ? 'text-brand-600 dark:text-brand-200' : 'text-stone-300 dark:text-slate-600'}`} />
    </button>
  )
}

function SettingsGroup({ title, children }) {
  return (
    <div className="space-y-1">
      <p className="px-2 pt-1 text-[11px] font-semibold tracking-wider text-stone-400 dark:text-slate-500">{title}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  )
}

export const Settings = () => {
  const theme = useSettingsStore((s) => s.theme)
  const setTheme = useSettingsStore((s) => s.setTheme)
  const setAllTx = useTransactionStore((s) => s.setAll)
  const resetCats = useCategoryStore((s) => s.resetDefaults)
  const clearBudgets = useBudgetStore((s) => s.clear)
  const setBudgetBackupData = useBudgetStore((s) => s.setBackupData)
  const setAllAssets = useAssetStore((s) => s.setAll)
  const clearAssets = useAssetStore((s) => s.clear)
  const setAllSnapshots = useSnapshotStore((s) => s.setAll)
  const clearSnapshots = useSnapshotStore((s) => s.clear)
  const setAllPools = usePoolStore((s) => s.setAll)
  const clearPools = usePoolStore((s) => s.clear)
  const setAllAllocations = useAllocationStore((s) => s.setAll)
  const clearAllocations = useAllocationStore((s) => s.clear)
  const setAllCurrencies = useCurrencyStore((s) => s.setAll)
  const clearCurrencies = useCurrencyStore((s) => s.clear)
  const setAllAccountTypes = useAssetAccountTypeStore((s) => s.setAll)
  const setAllAssetChanges = useAssetChangeStore((s) => s.setAll)
  const clearAccountTypes = useAssetAccountTypeStore((s) => s.clear)

  const currencies = useCurrencyStore((s) => s.currencies)
  const types = useAssetAccountTypeStore((s) => s.types)
  const assets = useAssetStore((s) => s.assets)
  const snapshots = useSnapshotStore((s) => s.snapshots)
  const pools = usePoolStore((s) => s.pools)
  const allocations = useAllocationStore((s) => s.allocations)
  const assetChanges = useAssetChangeStore((s) => s.records)

  const fileRef = useRef(null)
  const [view, setView] = useState(null) // null | 'appearance' | 'backups' | 'excel' | 'json' | 'currencies' | 'accountTypes' | 'budget' | 'category' | 'sharing' | 'about'
  const [confirmClear, setConfirmClear] = useState(false)
  const [importMsg, setImportMsg] = useState('')
  const [excelImportOpen, setExcelImportOpen] = useState(false)
  const [excelExportOpen, setExcelExportOpen] = useState(false)
  const [backups, setBackups] = useState(() => getBackups())
  const [restoreTarget, setRestoreTarget] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const refreshBackups = () => setBackups(getBackups())

  const flash = (msg) => {
    setImportMsg(msg)
    setTimeout(() => setImportMsg(''), 2500)
  }

  const handleSaveToFolder = async (b) => {
    const ok = await saveBackupToProject(b.id)
    if (ok) {
      refreshBackups()
      flash('已保存到本机项目文件夹 backups/（仅本地开发版可用）')
    } else {
      downloadBackup(b.id)
      flash('开发服务器未运行，已改为浏览器下载')
    }
  }

  const handleSaveAll = async () => {
    const results = await Promise.all(backups.map((b) => saveBackupToProject(b.id)))
    refreshBackups()
    const okCount = results.filter(Boolean).length
    flash(
      okCount === backups.length
        ? `已保存 ${okCount} 个备份到本机项目文件夹 backups/（仅本地开发版可用）`
        : `部分失败：仅 ${okCount}/${backups.length} 已保存`
    )
  }

  const txCount = useTransactionStore((s) => s.transactions.length)

  const handleExport = () => {
    exportAll()
    flash('已导出 JSON 到下载文件夹')
  }

  const handleImport = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = await importAll(file)
      if (Array.isArray(data.transactions)) setAllTx(data.transactions)
      if (Array.isArray(data.assets)) setAllAssets(data.assets)
      if (Array.isArray(data.snapshots)) setAllSnapshots(data.snapshots)
      if (Array.isArray(data.pools)) setAllPools(data.pools)
      if (Array.isArray(data.allocations)) setAllAllocations(data.allocations)
      if (Array.isArray(data.currencies)) setAllCurrencies(data.currencies.length ? data.currencies : buildDefaultCurrencies())
      if (Array.isArray(data.assetAccountTypes)) setAllAccountTypes(data.assetAccountTypes.length ? data.assetAccountTypes : buildDefaultAccountTypes())
      if (Array.isArray(data.assetChanges)) setAllAssetChanges(data.assetChanges)
      if (data.budgets) setBudgetBackupData(data.budgets)
      if (Array.isArray(data.categories)) resetCats()
      flash(`JSON 导入成功${Array.isArray(data.transactions) ? `：${data.transactions.length} 条记录` : ''}`)
    } catch (err) {
      flash('JSON 导入失败：' + err.message)
    }
  }

  const handleClearAll = () => {
    clearAll()
    setAllTx([])
    resetCats()
    clearBudgets()
    clearAssets()
    clearSnapshots()
    clearPools()
    clearAllocations()
    clearCurrencies()
    clearAccountTypes()
    setAllCurrencies(buildDefaultCurrencies())
    setAllAccountTypes(buildDefaultAccountTypes())
    setConfirmClear(false)
    flash('已清空所有数据')
  }

  const loadSample = () => {
    const sample = generateSample()
    setAllTx(sample)
    flash(`已加载 ${sample.length} 条示例数据`)
  }

  const currencyCount = activeCurrencies(currencies).length
  const typeCount = activeTypes(types).length
  const activeDesktopView = view || 'category'

  const renderPanel = (currentView) => {
    switch (currentView) {
      case 'appearance':
        return (
          <Card>
            <h3 className="text-base font-semibold mb-1">外观主题</h3>
            <p className="text-xs text-stone-400 mb-4">选择适合你的界面明暗模式</p>
            <div className="grid grid-cols-3 gap-3">
              {THEMES.map((t) => {
                const Icon = t.icon
                const active = theme === t.value
                return (
                  <button
                    key={t.value}
                    onClick={() => setTheme(t.value)}
                    className={`p-4 rounded-2xl border transition flex flex-col items-center gap-2 ${
                      active
                        ? 'border-brand-600 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-100 shadow-soft'
                        : 'border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-300 hover:bg-stone-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-xs font-medium">{t.label}</span>
                  </button>
                )
              })}
            </div>
          </Card>
        )
      case 'budget':
        return <BudgetPanel />
      case 'category':
        return <CategoryManager />
      case 'backups':
        return (
          <Card>
            <h3 className="text-base font-semibold mb-1 flex items-center gap-2">
              <History className="w-4 h-4 text-brand-600 dark:text-brand-300" />
              每月自动备份
            </h3>
            <p className="text-xs text-stone-400 mb-4 leading-relaxed">
              每月首次在此浏览器打开时创建本机快照，保留最近 {MAX_BACKUPS} 份。线上网页不会自动写入 OneDrive；云端自动备份由 Cloudflare Worker 保存到 D1，再由本机同步脚本下载到 OneDrive。
            </p>
            {backups.length === 0 ? (
              <p className="text-xs text-stone-400">暂无备份</p>
            ) : (
              <>
                <ul className="space-y-2">
                  {backups.map((b) => (
                    <li
                      key={b.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-stone-200/70 dark:border-slate-700 bg-stone-50/60 dark:bg-slate-800/40 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {MONTH_LABEL(b.month)}
                          {b.month === CURRENT_MONTH() && (
                            <span className="ml-1.5 text-[11px] font-medium text-brand-700 dark:text-brand-200 bg-brand-50 dark:bg-brand-500/20 px-1.5 py-0.5 rounded">本月</span>
                          )}
                          <span
                            title={b.savedToFolder ? '已保存到项目文件夹' : '未保存到项目文件夹'}
                            className={`ml-1.5 inline-block w-1.5 h-1.5 rounded-full align-middle ${
                              b.savedToFolder ? 'bg-income' : 'bg-expense'
                            }`}
                          />
                        </p>
                        <p className="text-xs text-stone-400 truncate mt-0.5">
                          {formatDateTime(b.createdAt)} · {b.txCount} 条记录
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          title="保存到项目文件夹"
                          aria-label="保存到项目文件夹"
                          leftIcon={<FolderDown className="w-4 h-4" />}
                          onClick={() => handleSaveToFolder(b)}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          title="下载此备份"
                          aria-label="下载此备份"
                          leftIcon={<Download className="w-4 h-4" />}
                          onClick={() => {
                            downloadBackup(b.id)
                            flash('已下载备份文件')
                          }}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          title="恢复此备份"
                          aria-label="恢复此备份"
                          leftIcon={<RotateCcw className="w-4 h-4" />}
                          onClick={() => setRestoreTarget(b)}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          title="删除此备份"
                          aria-label="删除此备份"
                          leftIcon={<Trash2 className="w-4 h-4" />}
                          onClick={() => setDeleteTarget(b)}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
                <Button
                  block
                  variant="secondary"
                  size="sm"
                  className="mt-4"
                  leftIcon={<FolderDown className="w-4 h-4" />}
                  onClick={handleSaveAll}
                >
                  全部保存到本机项目文件夹
                </Button>
              </>
            )}
          </Card>
        )
      case 'excel':
        return (
          <Card>
            <h3 className="text-base font-semibold mb-1 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-brand-600 dark:text-brand-300" />
              Excel 数据导入与导出
            </h3>
            <p className="text-xs text-stone-400 mb-4">
              收支导入支持现有记账分类映射；导入的钱迹转账仍会自动联动生成资产变动。
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button block variant="secondary" leftIcon={<Download className="w-4 h-4" />} onClick={() => setExcelExportOpen(true)}>收支导出</Button>
              <Button block variant="secondary" leftIcon={<Download className="w-4 h-4" />} onClick={() => exportAssetsToExcel(assets, snapshots, pools, allocations, types)}>资产数据导出</Button>
              <Button block variant="secondary" leftIcon={<Download className="w-4 h-4" />} onClick={() => exportAssetChangesToExcel(assetChanges, assets, pools)}>资产变动导出</Button>
              <Button block variant="secondary" leftIcon={<Download className="w-4 h-4" />} onClick={() => exportBudgetToExcel(useBudgetStore.getState(), useTransactionStore.getState().transactions, useCategoryStore.getState().categories, useCurrencyStore.getState().currencies)}>预算数据导出</Button>
            </div>
            <div className="mt-3 pt-3 border-t border-stone-100 dark:border-slate-800">
              <Button block variant="primary" leftIcon={<Upload className="w-4 h-4" />} onClick={() => setExcelImportOpen(true)}>导入收支 Excel</Button>
            </div>
          </Card>
        )
      case 'json':
        return (
          <Card>
            <h3 className="text-base font-semibold mb-1 flex items-center gap-2">
              <FileJson className="w-4 h-4 text-brand-600 dark:text-brand-300" />
              JSON 备份与恢复
            </h3>
            <p className="text-xs text-stone-400 mb-4">
              当前共 {txCount} 条收支记录，建议定期导出完整 JSON 备份。
            </p>
            <div className="space-y-2.5">
              <Button block variant="secondary" leftIcon={<Download className="w-4 h-4" />} onClick={handleExport}>
                导出数据（JSON）
              </Button>
              <Button block variant="secondary" leftIcon={<Upload className="w-4 h-4" />} onClick={() => fileRef.current?.click()}>
                从 JSON 导入
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImport}
              />
              <Button block variant="secondary" leftIcon={<Sparkles className="w-4 h-4" />} onClick={loadSample}>
                加载示例数据
              </Button>
              <div className="pt-2 border-t border-stone-100 dark:border-slate-800">
                <Button block variant="danger" leftIcon={<Trash2 className="w-4 h-4" />} onClick={() => setConfirmClear(true)}>
                  清空所有数据
                </Button>
              </div>
            </div>
          </Card>
        )
      case 'currencies':
        return <CurrencyManager />
      case 'accountTypes':
        return <AccountTypeManager />
      case 'sharing':
        return <HouseholdSharing />
      case 'about':
        return (
          <Card>
            <h3 className="text-base font-semibold mb-2 flex items-center gap-2">
              <Info className="w-4 h-4 text-brand-600 dark:text-brand-300" />
              关于系统
            </h3>
            <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
              家庭理财与收支管理系统 v0.2.0<br />
              基于 React + Vite + Tailwind + Zustand，支持本地存储与云端同步。
            </p>
          </Card>
        )
      default:
        return <CategoryManager />
    }
  }

  const renderMenu = (currentActive) => (
    <div className="space-y-4">
      <Card className="!p-3 space-y-4">
        <SettingsGroup title="数据">
          <SettingsRow
            icon={Tags}
            title="收支分类"
            desc="自定义收入与支出分类"
            active={currentActive === 'category'}
            onClick={() => setView('category')}
          />
          <SettingsRow
            icon={History}
            title="每月自动备份"
            desc={`${backups.length} 个快照 · 每月首启自动创建`}
            active={currentActive === 'backups'}
            onClick={() => setView('backups')}
          />
          <SettingsRow
            icon={FileSpreadsheet}
            title="Excel 数据"
            desc="收支、资产与预算导入导出"
            active={currentActive === 'excel'}
            onClick={() => setView('excel')}
          />
          <SettingsRow
            icon={FileJson}
            title="备份与恢复"
            desc="JSON 导出、导入与数据管理"
            active={currentActive === 'json'}
            onClick={() => setView('json')}
          />
          <SettingsRow
            icon={Users}
            title="家庭成员共享"
            desc="邀请家庭成员查看或编辑账本"
            active={currentActive === 'sharing'}
            onClick={() => setView('sharing')}
          />
        </SettingsGroup>

        <SettingsGroup title="资产">
          <SettingsRow
            icon={Coins}
            title="币种字典"
            desc={`${currencyCount} 个币种`}
            active={currentActive === 'currencies'}
            onClick={() => setView('currencies')}
          />
          <SettingsRow
            icon={Landmark}
            title="账户类型"
            desc={`${typeCount} 个类型`}
            active={currentActive === 'accountTypes'}
            onClick={() => setView('accountTypes')}
          />
        </SettingsGroup>

        <SettingsGroup title="其他">
          <SettingsRow
            icon={Monitor}
            title="外观"
            desc="浅色 / 深色 / 跟随系统"
            active={currentActive === 'appearance'}
            onClick={() => setView('appearance')}
          />
          <SettingsRow
            icon={Info}
            title="关于"
            desc="版本与数据说明"
            active={currentActive === 'about'}
            onClick={() => setView('about')}
          />
        </SettingsGroup>
      </Card>

      {/* 数据概况小卡 */}
      <Card className="!p-3.5 bg-stone-50/90 dark:bg-slate-800/50">
        <div className="flex items-center gap-2 text-xs font-semibold text-stone-600 dark:text-slate-300 mb-2">
          <Database className="w-3.5 h-3.5 text-brand-600 dark:text-brand-300" />
          账本数据概况
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg bg-white dark:bg-slate-800 px-2.5 py-2 border border-stone-200/60 dark:border-slate-700/60">
            <div className="text-[10px] text-stone-400">收支记录</div>
            <div className="font-semibold tabular-nums text-stone-800 dark:text-slate-100 mt-0.5">{txCount} 条</div>
          </div>
          <div className="rounded-lg bg-white dark:bg-slate-800 px-2.5 py-2 border border-stone-200/60 dark:border-slate-700/60">
            <div className="text-[10px] text-stone-400">资产账户</div>
            <div className="font-semibold tabular-nums text-stone-800 dark:text-slate-100 mt-0.5">{(assets || []).length} 个</div>
          </div>
          <div className="rounded-lg bg-white dark:bg-slate-800 px-2.5 py-2 border border-stone-200/60 dark:border-slate-700/60">
            <div className="text-[10px] text-stone-400">资产变动</div>
            <div className="font-semibold tabular-nums text-stone-800 dark:text-slate-100 mt-0.5">{(assetChanges || []).length} 条</div>
          </div>
          <div className="rounded-lg bg-white dark:bg-slate-800 px-2.5 py-2 border border-stone-200/60 dark:border-slate-700/60">
            <div className="text-[10px] text-stone-400">本地快照</div>
            <div className="font-semibold tabular-nums text-stone-800 dark:text-slate-100 mt-0.5">{backups.length} 份</div>
          </div>
        </div>
      </Card>
    </div>
  )

  return (
    <div className="space-y-4">
      {importMsg && (
        <div className="card !py-2.5 !px-3.5 text-sm font-medium text-brand-700 dark:text-brand-100 bg-brand-50 dark:bg-brand-500/15 border-brand-200/70 dark:border-brand-500/30">
          {importMsg}
        </div>
      )}

      {/* 桌面端双栏设置工作台 */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 xl:col-span-4 sticky top-[88px]">
          {renderMenu(activeDesktopView)}
        </div>
        <div className="lg:col-span-7 xl:col-span-8 min-w-0">
          {renderPanel(activeDesktopView)}
        </div>
      </div>

      {/* 移动端单栏下钻 */}
      <div className="lg:hidden space-y-4">
        {view === null ? (
          renderMenu(null)
        ) : (
          <>
            <button
              onClick={() => setView(null)}
              className="inline-flex items-center gap-1 text-sm font-medium text-stone-500 hover:text-stone-800 dark:hover:text-slate-200"
            >
              <ArrowLeft className="w-4 h-4" /> 返回设置
            </button>
            {renderPanel(view)}
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={handleClearAll}
        title="清空所有数据"
        message="这将删除所有记录、预算、自定义分类，无法恢复。是否继续？"
        confirmText="清空"
      />

      <ConfirmDialog
        open={!!restoreTarget}
        onClose={() => setRestoreTarget(null)}
        onConfirm={() => restoreBackup(restoreTarget.id)}
        title="恢复自动备份"
        message={`将用 ${MONTH_LABEL(restoreTarget?.month)} 的快照覆盖当前所有数据，页面会自动刷新。是否继续？`}
        confirmText="恢复"
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          deleteBackup(deleteTarget.id)
          refreshBackups()
          setDeleteTarget(null)
          flash('已删除该备份')
        }}
        title="删除备份"
        message={`确定删除 ${MONTH_LABEL(deleteTarget?.month)} 的快照吗？`}
        confirmText="删除"
      />

      <ExcelImportDialog
        open={excelImportOpen}
        onClose={() => setExcelImportOpen(false)}
      />
      <ExcelExportDialog
        open={excelExportOpen}
        onClose={() => setExcelExportOpen(false)}
      />
    </div>
  )
}

const generateSample = () => {
  const cats = useCategoryStore.getState().categories
  const expenseCats = cats.filter((c) => c.type === 'expense')
  const incomeCats = cats.filter((c) => c.type === 'income')
  const list = []
  const cur = new Date(`${CURRENT_MONTH()}-01`)
  for (let m = 0; m < 3; m++) {
    const d = new Date(cur.getFullYear(), cur.getMonth() - m, 1)
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    for (let day = 1; day <= days; day++) {
      if (Math.random() < 0.6) {
        const cat = expenseCats[Math.floor(Math.random() * expenseCats.length)]
        list.push({
          id: `sample_${m}_${day}_e`,
          type: 'expense',
          amount: Number((Math.random() * 80 + 10).toFixed(2)),
          categoryId: cat.id,
          month: ym,
          note: '',
          createdAt: Date.now() - m * 30 * 86400000 - day * 86400000,
          updatedAt: Date.now() - m * 30 * 86400000 - day * 86400000,
        })
      }
    }
    if (incomeCats[0]) {
      list.push({
        id: `sample_${m}_salary`,
        type: 'income',
        amount: 32000 + Math.floor(Math.random() * 1000),
        categoryId: incomeCats[0].id,
        month: ym,
        note: '月度工资',
        createdAt: Date.now() - m * 30 * 86400000,
        updatedAt: Date.now() - m * 30 * 86400000,
      })
    }
  }
  return list
}

export default Settings
