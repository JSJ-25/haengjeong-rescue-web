import { useState } from 'react'
import { Plus } from 'lucide-react'
import { api } from '../api'
import { dayOff, holidaysKnown, nextWorkday } from '../holidays'
import { Alert, Badge, Card, ErrorBox, Modal, PageHead, REASON, Stat, Table, Tabs, dt, useApi, useApp, useDeptNames, projName, projectField, useModal, useUrlState, toNum } from '../ui'

// 날짜 순서: 요청일 ≤ 마감일 ≤ 최종 독촉일, 지급일은 마감일 이후
const notBefore = (key, label) => (v, all) => (all[key] && v < all[key] ? `${label}보다 빠를 수 없습니다.` : null)
const DATES = [
  { name: 'request_date', label: '제출 요청일', type: 'date', required: true },
  { name: 'due_date', label: '제출 마감일', type: 'date', required: true, validate: notBefore('request_date', '제출 요청일') },
  { name: 'final_reminder_date', label: '최종 독촉일', type: 'date', required: true, validate: notBefore('due_date', '제출 마감일') },
  { name: 'payment_date', label: '지급일', type: 'date', required: true, validate: notBefore('due_date', '제출 마감일') },
]
const STAGE = { request: '요청', due: '마감', final_reminder: '최종 독촉' }
const ALLOW_OFF = { name: 'allow_off', label: '주말·공휴일이어도 이 날짜로 저장', type: 'checkbox', full: true }

// 저장 전에 일정이 주말·공휴일에 걸리는지 확인한다. 걸리면 다음 평일을 제안하고, 담당자가 체크해야 그대로 저장한다.
// 독촉 알림이 휴일에 나가거나 실제 마감이 앞당겨지는 일을 막으려는 것이다.
function checkOff(v) {
  const hits = DATES.map((f) => [f.label, v[f.name], dayOff(v[f.name])]).filter(([, , off]) => off)
  const unknown = DATES.some((f) => v[f.name] && !holidaysKnown(v[f.name]))
  if (hits.length && !v.allow_off) {
    throw new Error([
      '주말·공휴일에 걸린 날짜가 있습니다.',
      ...hits.map(([label, d, off]) => `· ${label} ${d} (${off}) → 다음 평일 ${nextWorkday(d) ?? '-'}`),
      '날짜를 고치거나, 그대로 두려면 아래 "주말·공휴일이어도 이 날짜로 저장"을 체크하세요.',
      unknown ? '그 해의 음력 명절·대체공휴일 자료가 없어 날짜가 고정된 공휴일과 주말만 확인했습니다.' : null,
    ].filter(Boolean).join('\n'))
  }
}

// 표의 날짜 옆에 쉬는 날이면 이유를 붙인다
const DateCell = ({ d }) => {
  const off = dayOff(d)
  return <span className="nowrap">{d}{off && <> <Badge v="x" tone="yellow">{off}</Badge></>}</span>
}

export default function Deadlines() {
  const { scope } = useApp()
  const depts = useDeptNames()
  const [modal, open] = useModal()
  const [sel, setSel] = useState(null)
  const list = useApi('/api/deadlines', { project_code: scope.project_code })
  const offCount = (list.data || []).filter((r) => DATES.some((f) => dayOff(r[f.name]))).length

  const create = () => open({
    title: '마감 일정 등록', cols: true,
    intro: '사업·업무월당 한 건입니다. 일정에 맞춰 미제출 부서에 독촉 알림이 갑니다.\n주말·공휴일에 걸린 날짜는 저장 전에 알려 드립니다.',
    initial: { project_code: scope.project_code, work_month: scope.work_month },
    fields: [projectField(depts, { required: true }), { name: 'work_month', label: '업무월', type: 'month', required: true }, ...DATES, ALLOW_OFF],
    onSubmit: async ({ allow_off, ...v }) => { checkOff({ ...v, allow_off }); await api.post('/api/deadlines', v); list.reload() },
  })
  const edit = (s) => open({
    title: `${s.work_month} 일정 수정`, cols: true, initial: s,
    intro: '주말·공휴일에 걸린 날짜는 저장 전에 알려 드립니다.',
    fields: [...DATES, ALLOW_OFF, REASON],
    onSubmit: async ({ request_date, due_date, final_reminder_date, payment_date, reason, allow_off }) => {
      checkOff({ request_date, due_date, final_reminder_date, payment_date, allow_off })
      await api.put(`/api/deadlines/${s.id}`, { request_date, due_date, final_reminder_date, payment_date, reason })
      list.reload()
    },
  })

  return (
    <>
      <PageHead tag="FN-15" title="마감·독촉 관리" desc="월별 제출 일정과 부서별 제출 현황을 관리합니다. 행을 누르면 현황을 봅니다.">
        <button className="btn primary" onClick={create}><Plus size={16} />일정 등록</button>
      </PageHead>
      {offCount > 0 && <Alert type="warn">주말·공휴일에 걸린 날짜가 있는 일정이 {offCount}건 있습니다. 노란 표시를 확인하고 필요하면 수정하세요.</Alert>}
      <Card>
        <Table {...list} rows={list.data} onRow={setSel} empty="등록된 일정이 없습니다." columns={[
          { key: 'project_code', label: '사업' }, { key: 'work_month', label: '업무월', render: (r) => <b>{r.work_month}</b> },
          { key: 'request_date', label: '요청일', render: (r) => <DateCell d={r.request_date} /> }, { key: 'due_date', label: '마감일', render: (r) => <DateCell d={r.due_date} /> },
          { key: 'final_reminder_date', label: '최종 독촉', render: (r) => <DateCell d={r.final_reminder_date} /> }, { key: 'payment_date', label: '지급일', render: (r) => <DateCell d={r.payment_date} /> },
          { key: 'a', label: '', render: (r) => <button className="btn sm" onClick={(e) => { e.stopPropagation(); edit(r) }}>수정</button> },
        ]} />
      </Card>
      {sel && <Status s={sel} onClose={() => setSel(null)} />}
      {modal}
    </>
  )
}

function Status({ s, onClose }) {
  const depts = useDeptNames()
  const [modal, open] = useModal()
  const [tab, setTab] = useUrlState('tab', 'status')
  const status = useApi(`/api/deadlines/${s.id}/submission-status`)
  const targets = useApi(`/api/deadlines/${s.id}/submission-targets`)
  const reminders = useApi(tab === 'reminders' ? `/api/deadlines/${s.id}/reminders` : null)
  const t = targets.data
  const rev = t?.revision ?? 0
  const reload = () => { status.reload(); targets.reload() }

  const refresh = () => open({
    title: '제출 부서 자동 선정', intro: '직접 포함·제외한 부서와 확정 결과는 그대로 두고 다시 고릅니다.', fields: [REASON], submitLabel: '선정',
    onSubmit: async (v) => { await api.post(`/api/deadlines/${s.id}/submission-targets/refresh`, { ...v, expected_revision: rev }); reload() },
  })
  const confirmT = () => open({
    title: '제출 부서 확정', fields: [REASON], submitLabel: '확정',
    onSubmit: async (v) => { await api.post(`/api/deadlines/${s.id}/submission-targets/confirm`, { ...v, expected_revision: rev }); reload() },
  })
  const adjust = (d) => open({
    title: `${depts?.get(d.department_code) ?? d.department_code} 제출 부서 조정`,
    initial: { manual_override: d.manual_override || '' },
    fields: [{ name: 'manual_override', label: '조정', type: 'select', options: [['include', '포함'], ['exclude', '제외']], hint: '선택 안 함이면 자동 선정 결과를 따릅니다' }, REASON],
    onSubmit: async (v) => { await api.put(`/api/deadlines/${s.id}/submission-targets/${d.department_code}`, { expected_revision: rev, reason: v.reason, manual_override: v.manual_override || null }); reload() },
  })

  const sum = status.data?.summary
  const notFound = status.error?.status === 404 || status.error?.status === 422
  return (
    <Modal wide title={`${projName(depts, s.project_code)} · ${s.work_month} 제출 현황`} onClose={onClose}
      footer={<><button className="btn" onClick={refresh}>제출 부서 자동 선정</button><button className="btn primary" disabled={!t || !t.has_unconfirmed_changes && t.confirmed_revision !== null} onClick={confirmT}>제출 부서 확정</button></>}>
      {t?.has_unconfirmed_changes && <div className="alert warn">확정하지 않은 제출 부서 변경이 있습니다.</div>}
      {notFound ? <div className="alert info">제출 부서를 고르고 확정하면 현황이 나옵니다.</div> : <ErrorBox error={status.error} />}
      {sum && (
        <div className="grid grid-4" style={{ marginBottom: 16 }}>
          <Stat label="대상 부서" value={sum.total_departments} unit="곳" />
          <Stat label="제출률" value={toNum(sum.submission_rate) === null ? '-' : toNum(sum.submission_rate).toFixed(0)} unit="%" />
          <Stat label="승인률" value={toNum(sum.approval_rate) === null ? '-' : toNum(sum.approval_rate).toFixed(0)} unit="%" />
          <Stat label="기한 초과" value={sum.overdue_departments} unit="곳" attn={sum.overdue_departments > 0} />
        </div>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[['status', '부서별 현황'], ['targets', '제출 부서 선정'], ['reminders', '독촉 이력']]} />
      <div className="card">
        {tab === 'status' && <Table {...status} error={null} rows={status.data?.departments} empty="확정된 대상이 없습니다." columns={[
          { key: 'department_code', label: '부서' },
          { key: 'display_status', label: '상태', render: (r) => <Badge v={r.display_status} /> },
          { key: 'latest_version', label: '제출 차수', render: (r) => (r.latest_version ? `${r.latest_version}차` : '-') },
          { key: 'submitted_at', label: '제출 시각', render: (r) => dt(r.submitted_at) },
          { key: 'late', label: '', render: (r) => r.submitted_late && <Badge v="needs_review">늦은 제출</Badge> },
        ]} />}
        {tab === 'targets' && <Table {...targets} error={null} rows={t?.departments} empty="'제출 부서 자동 선정'을 먼저 누르세요." columns={[
          { key: 'department_code', label: '부서' },
          { key: 'auto_selected', label: '자동 선정', render: (r) => (r.auto_selected ? '포함' : '-') },
          { key: 'manual_override', label: '직접 조정', render: (r) => (r.manual_override === 'include' ? '포함' : r.manual_override === 'exclude' ? '제외' : '-') },
          { key: 'candidate_included', label: '자동 선정 결과', render: (r) => (r.candidate_included ? <Badge v="submitted">포함</Badge> : <Badge v="x">제외</Badge>) },
          { key: 'confirmed_included', label: '확정', render: (r) => (r.confirmed_included === null ? '-' : r.confirmed_included ? '포함' : '제외') },
          { key: 'a', label: '', render: (r) => <button className="btn sm" onClick={() => adjust(r)}>조정</button> },
        ]} />}
        {tab === 'reminders' && <Table {...reminders} rows={reminders.data?.items} empty="보낸 독촉이 없습니다." columns={[
          { key: 'department_code', label: '부서' }, { key: 'stage', label: '단계', render: (r) => STAGE[r.stage] },
          { key: 'scheduled_date', label: '예정일' }, { key: 'sent_at', label: '발송', render: (r) => dt(r.sent_at) },
          { key: 'submission_status', label: '당시 상태', render: (r) => <Badge v={r.submission_status} /> },
        ]} />}
      </div>
      {modal}
    </Modal>
  )
}
