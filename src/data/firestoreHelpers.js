import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../firebase'
import { CHECKLIST_TEMPLATE } from './checklistTemplate'

// 결산은 다음 달 초에 전월 것을 진행하므로, 기본 조회 기간은 "오늘이 속한 달의 전월"입니다.
// 예: 오늘이 2026-08-04 이면 "2026-07"을 반환 (YYYY-MM)
export function currentPeriodId(date = new Date()) {
  const prevMonth = new Date(date.getFullYear(), date.getMonth() - 1, 1)
  const y = prevMonth.getFullYear()
  const m = String(prevMonth.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

// "2026-06" -> "2026년 6월" (화면 표시용, 저장되는 id 자체는 그대로 YYYY-MM 유지)
export function formatPeriodLabel(periodId) {
  const [y, m] = periodId.split('-')
  return `${y}년 ${Number(m)}월`
}

export function periodsCollection() {
  return collection(db, 'periods')
}

export function periodDoc(periodId) {
  return doc(db, 'periods', periodId)
}

export function itemsCollection(periodId) {
  return collection(db, 'periods', periodId, 'items')
}

// 항목 구성(구분/항목/내용/비고/순서)만 남기고 월별 진행 상태(상태/담당자)는 비웁니다.
function itemStructure(it, order) {
  return {
    category: it.category || '',
    item: it.item || '',
    content: it.content || '',
    note: it.note || '',
    order,
    status: '',
    assignee: '',
    ...(it.custom ? { custom: true } : {}),
  }
}

function itemKey(it) {
  return [it.category, it.item, it.content].map((v) => (v || '').trim()).join('|')
}

// periodId 보다 앞선 월 중 가장 최근 월의 id (없으면 null). id는 YYYY-MM이라 문자열 비교로 충분합니다.
export async function findPreviousPeriodId(periodId) {
  const snap = await getDocs(periodsCollection())
  const prev = snap.docs.map((d) => d.id).filter((id) => id < periodId).sort()
  return prev.length ? prev[prev.length - 1] : null
}

async function getSortedItems(periodId) {
  const snap = await getDocs(query(itemsCollection(periodId), orderBy('order')))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

// 해당 월 문서가 없으면 새로 생성 (관리자 전용 - 규칙상 로그인 필요)
// 직전 월이 있으면 그 달의 항목 구성(추가/수정/삭제 반영)을 복사하고, 없으면 기본 템플릿을 사용합니다.
export async function ensurePeriod(periodId, meta = {}) {
  const ref = periodDoc(periodId)
  const snap = await getDoc(ref)
  if (snap.exists()) return false

  const prevId = await findPreviousPeriodId(periodId)
  const prevItems = prevId ? await getSortedItems(prevId) : []
  const source = prevItems.length ? prevItems : CHECKLIST_TEMPLATE

  await setDoc(ref, {
    manager: meta.manager || '',
    reviewer: meta.reviewer || '',
    reviewRequestDate: meta.reviewRequestDate || '',
    reviewCompleteDate: meta.reviewCompleteDate || '',
    startDate: meta.startDate || '',
    endDate: meta.endDate || '',
    createdAt: Date.now(),
    copiedFrom: prevItems.length ? prevId : 'template',
  })

  const batch = writeBatch(db)
  source.forEach((it, idx) => {
    const itemRef = doc(itemsCollection(periodId), `item-${idx}`)
    batch.set(itemRef, itemStructure(it, idx))
  })
  await batch.commit()
  return true
}

// 직전 월에는 있고 이번 월에는 없는 항목(구분+항목+내용 기준)을 이번 월 끝에 추가합니다.
export async function importMissingFromPrevious(periodId) {
  const prevId = await findPreviousPeriodId(periodId)
  if (!prevId) return { prevId: null, added: 0 }

  const [prevItems, curItems] = await Promise.all([getSortedItems(prevId), getSortedItems(periodId)])
  const existing = new Set(curItems.map(itemKey))
  const missing = prevItems.filter((it) => !existing.has(itemKey(it)))
  if (!missing.length) return { prevId, added: 0 }

  let nextOrder = curItems.reduce((m, it) => Math.max(m, Number(it.order) || 0), -1) + 1
  const batch = writeBatch(db)
  missing.forEach((it) => {
    batch.set(doc(itemsCollection(periodId)), itemStructure(it, nextOrder++))
  })
  await batch.commit()
  return { prevId, added: missing.length }
}

export function subscribeItems(periodId, cb) {
  const q = query(itemsCollection(periodId), orderBy('order'))
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
  })
}

export function subscribePeriodMeta(periodId, cb) {
  return onSnapshot(periodDoc(periodId), (snap) => {
    cb(snap.exists() ? { id: snap.id, ...snap.data() } : null)
  })
}

export async function updateItemStatus(periodId, itemId, status) {
  await updateDoc(doc(itemsCollection(periodId), itemId), { status })
}

export async function updateItemNote(periodId, itemId, note) {
  await updateDoc(doc(itemsCollection(periodId), itemId), { note })
}

export async function updateItemAssignee(periodId, itemId, assignee) {
  await updateDoc(doc(itemsCollection(periodId), itemId), { assignee })
}

export async function updateItemFields(periodId, itemId, fields) {
  await updateDoc(doc(itemsCollection(periodId), itemId), fields)
}

export async function deleteItem(periodId, itemId) {
  await deleteDoc(doc(itemsCollection(periodId), itemId))
}

export async function addCustomItem(periodId, { category, item, content }) {
  const snap = await getDocs(itemsCollection(periodId))
  const nextOrder = snap.size
  const ref = doc(itemsCollection(periodId))
  await setDoc(ref, {
    category,
    item,
    content,
    note: '',
    status: '',
    assignee: '',
    order: nextOrder,
    custom: true,
  })
}

export async function updatePeriodMeta(periodId, meta) {
  await updateDoc(periodDoc(periodId), meta)
}

export async function listAllPeriods() {
  const snap = await getDocs(query(periodsCollection(), orderBy('createdAt', 'desc')))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}
