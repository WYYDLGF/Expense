/** 家庭成员（资产归属的唯一数据源） */
export const USERS = [
  { id: 'rll', name: 'RLL' },
  { id: 'wyy', name: 'WYY' },
]

export const USER_LABEL = (id) => USERS.find((u) => u.id === id)?.name || '未设置归属'

export const UNASSIGNED_LABEL = '未设置归属'