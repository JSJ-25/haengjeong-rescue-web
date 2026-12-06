import { useState } from 'react'
import { api } from '../api'
import { Badge, Person, Card, ErrorBox, Modal, PageHead, Stat, Table, date, num, useApi, useApp, useModal, won } from '../ui'
import { canEdit } from '../roles'

const KIND_NAME = { join: '입사', exit: '퇴사' }

export default function Settlements() {
  const { scope, toast, user } = useApp()
  const can = canEdit(user.role)
  const [modal, open] = useModal()
  const [view, setView] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null) // 정산 중이거나 기존 정산을 불러오는 행
  const on = !!scope.project_code
  const q = { project_code: scope.project_code, work_month: scope.work_month, department_code: scope.department_code }
  const list = useApi(on ? '/api/settlements/periods' : null, q)
  // 같은 이름이 여러 줄(재입사·대체 등) 나와도 구분되게 그달 참여자 목록과 맞춰 주민번호 앞자리를 붙인다
  const people = useApi(on ? '/api/participants' : null, q)
  const rrn = Object.fromEntries((people.data || []).map((x) => [x.participation_id, x.resident_num_masked]))

  const run = async (p, kind) => {
    await api.post(`/api/settlements/${p.participation_id}/calculate`, { kind })
    toast('정산했습니다.')
    list.reload()
    // 확인 창이 먼저 닫힌 뒤 결과 창을 연다(두 창이 겹치며 화면 스크롤 잠금이 풀리지 않게)
    setTimeout(() => setView({ p, kind }))
  }

  const calc = async (p, kind) => {
    setError(null)
    const key = `${p.participation_id}|${kind}`
    // 처음 정산은 바로 계산한다
    if (!p.settlements?.[kind]) {
      setBusy(key)
      try { await run(p, kind) } catch (e) { setError(e) } finally { setBusy(null) }
      return
    }
    // 다시 정산은 기존 금액을 덮어쓰고, 이 금액이 4대보험 자격상실신고(EX-02)의 퇴사 월 보수로 쓰이므로 기존 금액을 보여 주고 확인받는다
    setBusy(key)
    let cur = null
    try { cur = await api.get(`/api/settlements/${p.participation_id}`, { kind }) } catch { /* 기존 금액을 못 불러와도 확인은 받는다 */ }
    setBusy(null)
    open({
      title: <>{p.name} {KIND_NAME[kind]} 다시 정산</>, danger: true,
      intro: [
        '다시 정산하면 지금 저장된 정산 금액을 새 계산 결과로 바꿉니다.',
        cur ? `지금 저장된 금액: 근무급 ${won(cur.base_pay)} · 주휴수당 ${won(cur.weekly_holiday_pay)} · 미사용 연차 ${won(cur.unused_annual_leave_pay)} · 예상 보수액 ${won(cur.expected_pay)}` : '지금 저장된 금액을 불러오지 못했습니다.',
        kind === 'exit' ? '퇴사 정산 금액은 4대보험 자격상실신고서의 퇴사 월 보수로 쓰입니다. 이미 신고했다면 신고 내용과 달라질 수 있습니다.' : null,
      ].filter(Boolean).join('\n'),
      submitLabel: '다시 정산',
      onSubmit: async () => { await run(p, kind); return false },
    })
  }

  // 이 줄에 필요한 정산(입사·퇴사)만 한 줄씩 "종류 · 상태 · 버튼" 순서로 붙여 보여 준다.
  // 해당 없는 정산("대상 아님")은 보여 주지 않는다.
  const kinds = (r) => ['join', 'exit'].filter((k) => (k === 'join' ? r.joined : r.exited))
  const kindLabel = (r) => (r.joined && r.exited ? '중도 입사·퇴사' : r.joined ? '중도 입사' : '중도 퇴사')
  const settleCell = (r) => (
    <div className="settle-list">
      {kinds(r).map((k) => {
        const st = r.settlements?.[k]
        const working = busy === `${r.participation_id}|${k}`
        return (
          <div key={k} className="settle-row">
            <span className="settle-kind">{KIND_NAME[k]} 정산</span>
            {st ? <Badge v={st} /> : <Badge v="x" tone="yellow">아직 안 함</Badge>}
            {st && <button className="btn sm ghost" onClick={() => setView({ p: r, kind: k })} aria-label={`${r.name} ${KIND_NAME[k]} 정산 결과 보기`}>결과 보기</button>}
            {can && <button className={`btn sm${st ? '' : ' primary'}`} disabled={!!busy} onClick={() => calc(r, k)}>{working ? '처리 중…' : st ? '다시 정산' : '정산하기'}</button>}
          </div>
        )
      })}
    </div>
  )

  return (
    <>
      <PageHead tag="FN-14" title="중도 입·퇴사 정산" desc="전자출석과 서버 급여 규칙으로 일할 근무급·주휴·미사용 연차를 계산합니다. 퇴사 정산 금액은 4대보험 자격상실신고서의 퇴사 월 보수가 됩니다." />
      {!on && <div className="alert info">상단에서 사업을 선택하세요.</div>}
      <ErrorBox error={error} />
      {on && (
        <Card title={`${scope.work_month} 입·퇴사자`}>
          <Table {...list} rows={list.data} empty="이 달에 입사하거나 퇴사한 사람이 없습니다." columns={[
            { key: 'name', label: '성명', render: (r) => <Person name={r.name} sub={rrn[r.participation_id]} /> },
            { key: 'department_code', label: '부서' },
            { key: 'kind', label: '구분', sort: false, render: (r) => kindLabel(r) },
            { key: 'p', label: '이달 근무 기간', render: (r) => `${date(r.period_start)} ~ ${date(r.period_end)}` },
            { key: 'rep', label: '대체 관계', render: (r) => (r.replaces ? '대신 들어옴' : r.replaced_by ? '대신 나감(후임 있음)' : '-') },
            { key: 'a', label: '정산', sort: false, render: settleCell },
          ]} />
        </Card>
      )}
      {view && <SettlementView {...view} onClose={() => setView(null)} />}
      {modal}
    </>
  )
}

function SettlementView({ p, kind, onClose }) {
  const s = useApi(`/api/settlements/${p.participation_id}`, { kind })
  const d = s.data
  return (
    <Modal wide title={<>{p.name} {kind === 'join' ? '입사' : '퇴사'} 정산</>} onClose={onClose}>
      <ErrorBox error={s.error} />
      {d && (
        <>
          {d.stale && <div className="alert warn">정산 뒤 참여 종료일이 바뀌었습니다. 다시 정산해야 4대보험 자격상실신고서에 쓸 수 있습니다.</div>}
          {d.snapshot.warnings.map((w) => <div key={w.code} className="alert info">{w.message}</div>)}
          <div className="grid grid-4" style={{ marginBottom: 16 }}>
            <Stat label="근무급" value={num(d.base_pay)} unit="원" hint={`${num(d.snapshot.worked_hours)}시간`} />
            <Stat label="주휴수당" value={num(d.weekly_holiday_pay)} unit="원" hint={`${num(d.snapshot.weekly_holiday_hours)}시간`} />
            <Stat label="미사용 연차" value={num(d.unused_annual_leave_pay)} unit="원" />
            <Stat label="예상 보수액" value={num(d.expected_pay)} unit="원" />
          </div>
          <div className="card">
            <Table rows={d.snapshot.weekly_holidays} empty="주휴 대상 주가 없습니다." columns={[
              { key: 'week_start', label: '주 시작' }, { key: 'attribution_date', label: '주휴 붙는 날' },
              { key: 'sd', label: '근무하기로 한 날', num: true, render: (r) => r.scheduled_days.length },
              { key: 'qualified', label: '만근', render: (r) => (r.qualified ? <Badge v="completed">충족</Badge> : <Badge v="absent">미충족</Badge>) },
              { key: 'hours', label: '주휴 시간', num: true },
            ]} />
          </div>
        </>
      )}
    </Modal>
  )
}
