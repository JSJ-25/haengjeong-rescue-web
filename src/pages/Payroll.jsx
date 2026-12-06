import { useState } from 'react'
import { api } from '../api'
import PayrollBreakdown from './PayrollBreakdown'
import { Alert, Badge, Card, ErrorBox, Modal, Person, PageHead, REASON, Stat, Table, Tabs, clean, num, useApi, useApp, useDeptNames, deptField, projName, useModal, won, useUrlState, label, RECALC_REASON } from '../ui'
import { canEdit } from '../roles'

const AMOUNT_COLS = [
  { key: 'base_pay', label: '기본급', num: true, render: (r) => won(r.base_pay) },
  { key: 'weekly_holiday_pay', label: '주휴수당', num: true, render: (r) => won(r.weekly_holiday_pay) },
  { key: 'paid_leave_pay', label: '유급휴가', num: true, render: (r) => won(r.paid_leave_pay) },
  { key: 'allowance_pay', label: '수당', num: true, render: (r) => won(r.allowance_pay) },
  { key: 'gross_pay', label: '총지급', num: true, render: (r) => <b>{won(r.gross_pay)}</b> },
  { key: 'worker_deductions', label: '공제', num: true, render: (r) => won(r.worker_deductions) },
  { key: 'net_pay', label: '실지급', num: true, render: (r) => won(r.net_pay) },
]

export default function Payroll() {
  const [tab, setTab] = useUrlState('tab', 'summary')
  return (
    <>
      <PageHead tag="FN-03" title="인건비 계산" desc="관리자가 등록한 사업·연도별 규칙과 확인된 근태로 서버가 계산합니다." />
      <Tabs value={tab} onChange={setTab} tabs={[['summary', '월별 집계'], ['people', '개인별 계산'], ['rules', '계산 규칙']]} />
      {tab === 'summary' && <Summary />}
      {tab === 'people' && <People />}
      {tab === 'rules' && <Rules />}
    </>
  )
}

// 지난 계산에 쓴 입력값(서버가 계산 근거에 저장)을 그대로 다시 보내 재계산한다.
// 근태·계약·규칙 등 원천 자료는 서버가 새로 읽으므로, 담당자가 입력한 조정값만 지난 값을 재사용하는 것이다.
// 예전 방식(policy를 직접 보낸 계산)이나 지급이 잠긴 급여는 자동으로 다시 계산하지 않는다.
const reusableInput = (d) => {
  const input = d?.rule_snapshot?.input
  if (!d || d.payment_locked) return [null, '지급이 잠겨 다시 계산할 수 없음']
  if (!input || 'policy' in input) return [null, '예전 방식 계산이라 직접 다시 계산해야 함']
  return [input, null]
}

function Summary() {
  const { scope, user } = useApp()
  const can = canEdit(user.role)
  const [modal, open] = useModal()
  const [sel, setSel] = useState(null)
  // 일괄 재계산 진행: { done, total, failed: [{ name, msg }], skipped: [{ name, msg }], running }
  const [bulk, setBulk] = useState(null)
  const q = { project_code: scope.project_code, work_month: scope.work_month, department_code: scope.department_code }
  const s = useApi(scope.project_code ? '/api/payroll/summary' : null, q)
  const need = s.data?.recalculation_required_count > 0
  // 재계산 대상은 참여 ID로만 오므로 참여자 목록과 맞춰 이름·부서를 보여 준다
  const people = useApi(scope.project_code && need ? '/api/participants' : null, q)
  if (!scope.project_code) return <div className="alert info">상단에서 사업을 선택하세요.</div>
  const d = s.data
  const byPid = Object.fromEntries((people.data || []).map((x) => [x.participation_id, x]))
  // 총괄 응답의 사유(reasons)는 비어서 오고, 사유는 개인별 급여 조회에서만 준다. 그래서 목록에는 사유를 싣지 않고 행을 눌러 보게 한다.
  const recalc = (d?.recalculation_required || []).map((x) => ({ ...byPid[x.participation_id], name: byPid[x.participation_id]?.name ?? '(목록에 없음)', participation_id: x.participation_id }))
  const running = !!bulk?.running

  const runAll = async (list) => {
    const failed = [], skipped = []
    let done = 0
    setBulk({ done, total: list.length, failed, skipped, running: true })
    for (const x of list) {
      try {
        const cur = await api.get(`/api/payroll/${x.participation_id}`, { work_month: scope.work_month })
        const [input, why] = reusableInput(cur)
        if (input) await api.post(`/api/payroll/${x.participation_id}/calculate`, input)
        else skipped.push({ name: x.name, msg: why })
      } catch (e) {
        failed.push({ name: x.name, msg: e.message })
        if (e.status === 401) break
      }
      done += 1
      setBulk({ done, total: list.length, failed: [...failed], skipped: [...skipped], running: true })
    }
    setBulk({ done, total: list.length, failed, skipped, running: false })
    s.reload()
  }

  const recalcAll = () => open({
    title: '재계산 대상 일괄 재계산', danger: true,
    intro: [
      `재계산이 필요한 ${num(recalc.length)}명을 한 명씩 차례로 다시 계산합니다.`,
      '근태·계약·규칙 같은 원천 자료는 서버가 새로 읽고, 주휴 시간·공제액·기관 부담금 같은 조정값은 지난 계산에 입력한 값을 그대로 씁니다.',
      '조정값도 바뀌어야 하는 사람은 일괄 재계산 대신 개인별로 다시 계산하세요. 지급이 잠겼거나 예전 방식으로 계산한 사람은 건너뜁니다.',
    ].join('\n'),
    submitLabel: `${num(recalc.length)}명 다시 계산`,
    onSubmit: async () => { runAll(recalc); return false },
  })

  const ok = bulk && bulk.done - bulk.failed.length - bulk.skipped.length
  const list = (xs) => xs.slice(0, 10).map((f) => `${f.name}(${f.msg})`).join(', ') + (xs.length > 10 ? ` 외 ${xs.length - 10}명` : '')
  const calculated = (d?.payment_statuses || []).find((x) => x.status === 'calculated')?.participant_count
  return (
    <>
      <ErrorBox error={s.error} />
      {bulk && (bulk.running
        ? <Alert type="info">다시 계산하는 중입니다… {num(bulk.done)} / {num(bulk.total)}명 (이 화면을 닫지 마세요)</Alert>
        : (
          <Alert type={bulk.failed.length || bulk.skipped.length ? 'warn' : 'success'}>
            {`${num(ok)}명을 다시 계산했습니다.`}
            {bulk.skipped.length > 0 && <>{'\n'}건너뜀 {num(bulk.skipped.length)}명: {list(bulk.skipped)}</>}
            {bulk.failed.length > 0 && <>{'\n'}실패 {num(bulk.failed.length)}명: {list(bulk.failed)}</>}
            {bulk.done < bulk.total && `\n로그인이 만료되어 ${num(bulk.total - bulk.done)}명은 시도하지 못했습니다.`}
            {' '}<button type="button" className="btn sm ghost" onClick={() => setBulk(null)}>닫기</button>
          </Alert>
        ))}
      <div className="grid grid-4">
        <Stat label="참여 인원" value={num(d?.participant_count)} unit="명" />
        <Stat label="총지급액" value={num(d?.totals.gross_pay)} unit="원" />
        <Stat label="실지급액" value={num(d?.totals.net_pay)} unit="원" />
        <Stat label="재계산 필요" value={num(d?.recalculation_required_count)} unit="건" attn={need} hint={need ? `아래 목록에서 확인${d?.warning_count ? ` · 경고 ${d.warning_count}건` : ''}` : d?.warning_count ? `경고 ${d.warning_count}건` : null} />
      </div>
      {need && (
        <Card title="재계산 필요" count={recalc.length} actions={<>
          <span className="muted">행을 누르면 바뀐 원천 자료와 계산 근거를 봅니다.</span>
          {can && <button className="btn sm primary" disabled={running || people.loading} onClick={recalcAll}>지난 입력값으로 일괄 재계산</button>}
        </>}>
          <Table loading={people.loading} rows={recalc} onRow={running ? undefined : setSel} empty="재계산 대상이 없습니다." columns={[
            { key: 'name', label: '성명', render: (r) => <Person name={r.name} sub={r.resident_num_masked} /> },
            { key: 'department_code', label: '부서' },
          ]} />
        </Card>
      )}
      <Card title="지급 상태별" actions={need && calculated ? <span className="muted">계산 완료 {num(calculated)}명 중 재계산 필요 {num(d.recalculation_required_count)}건 포함</span> : null}>
        <Table rows={d?.payment_statuses} loading={s.loading} columns={[
          { key: 'status', label: '상태', render: (r) => <Badge v={r.status} /> },
          { key: 'participant_count', label: '인원', num: true },
          ...AMOUNT_COLS.slice(4),
        ]} />
      </Card>
      <Card title="부서별">
        <Table rows={d?.departments} loading={s.loading} columns={[{ key: 'department_code', label: '부서' }, { key: 'participant_count', label: '인원', num: true }, ...AMOUNT_COLS]} />
      </Card>
      {sel && <PayrollDetail p={sel} onClose={() => setSel(null)} onChanged={s.reload} />}
      {modal}
    </>
  )
}

function People() {
  const { scope } = useApp()
  const [sel, setSel] = useState(null)
  const list = useApi('/api/participants', { project_code: scope.project_code, department_code: scope.department_code, work_month: scope.work_month })
  return (
    <Card title="이달 근무 대상자" actions={<span className="muted">행을 눌러 계산 근거를 보고 계산합니다.</span>}>
      <Table {...list} rows={list.data} onRow={setSel} empty="대상자가 없습니다." columns={[
        { key: 'name', label: '성명', render: (r) => <Person name={r.name} sub={r.resident_num_masked} /> },
        { key: 'department_code', label: '부서' },
        { key: 'contract_hours', label: '계약시간', num: true, render: (r) => (r.contract_hours == null ? '-' : `${r.contract_hours}시간`) },
        { key: 'unit_wage', label: '시급', num: true, render: (r) => won(r.unit_wage) },
        { key: 'status', label: '상태', render: (r) => <Badge v={r.status} /> },
      ]} />
      {sel && <PayrollDetail p={sel} onClose={() => setSel(null)} />}
    </Card>
  )
}

function PayrollDetail({ p, onClose, onChanged }) {
  const { scope, user } = useApp()
  const can = canEdit(user.role)
  const depts = useDeptNames()
  const [modal, open] = useModal()
  const r = useApi(`/api/payroll/${p.participation_id}`, { work_month: scope.work_month })
  const d = r.data
  const snap = d?.rule_snapshot
  const [view, setView] = useState('why')
  const [prevInput] = reusableInput(d)
  const prevAdj = prevInput?.department_adjustments || []
  const done = () => { r.reload(); onChanged?.() }

  const calc = () => {
    // 다시 계산이면 0 대신 지난 계산에 입력한 값으로 채운다. 한 부서로 계산한 경우만 이 창에 담을 수 있다.
    const one = prevAdj.length === 1 ? prevAdj[0] : null
    const initial = one
      ? {
          department_code: one.department_code, weekly_holiday_hours: one.weekly_holiday_hours, unused_annual_leave_hours: one.unused_annual_leave_hours,
          worker_deductions: one.worker_deductions, employer_contributions: one.employer_contributions,
          insurance_mode: prevInput.insurance_mode || 'manual', annual_leave_opening_hours: prevInput.annual_leave_opening_hours ?? 0,
          annual_leave_earned_months: String(prevInput.annual_leave_earned_months ?? 0),
        }
      : { department_code: p.department_code, weekly_holiday_hours: 0, unused_annual_leave_hours: 0, worker_deductions: 0, employer_contributions: 0, insurance_mode: 'manual', annual_leave_opening_hours: 0, annual_leave_earned_months: '0' }
    open({
      title: <>{p.name} {scope.work_month} 계산</>,
      intro: [
        '근태는 전자출석에서 가져옵니다. 부서별 조정값만 입력합니다.',
        one ? '지난 계산에 입력한 값으로 채워 두었습니다. 바뀐 값만 고치세요.' : null,
        prevAdj.length > 1 ? '지난 계산은 여러 부서로 나뉘어 있어 이 창에서는 한 부서만 입력할 수 있습니다. 지난 입력을 그대로 쓰려면 창을 닫고 "지난 입력값으로 다시 계산"을 누르세요.' : null,
      ].filter(Boolean).join('\n'),
      cols: true,
      initial,
      fields: [
        deptField(depts, p.project_code || scope.project_code, { required: true }),
        {
          name: 'insurance_mode', label: '보험료 반영', type: 'select', required: true,
          options: [['manual', '직접 입력 (보험료를 근로자 공제액에 포함)'], ['linked', '4대보험 화면의 확정 보험료 사용']],
          hint: '확정 보험료를 쓰면 근로자 공제액에는 보험료를 뺀 기타 공제만 입력합니다.',
        },
        { name: 'weekly_holiday_hours', label: '주휴 시간', type: 'number', min: 0, step: '0.5', required: true },
        { name: 'unused_annual_leave_hours', label: '미사용 연차 정산 시간', type: 'number', min: 0, step: '0.5', required: true },
        { name: 'worker_deductions', label: '근로자 공제액(원)', type: 'number', min: 0, required: true },
        { name: 'employer_contributions', label: '기관 부담금(원)', type: 'number', min: 0, required: true },
        { name: 'annual_leave_opening_hours', label: '월초 남은 연차 시간', type: 'number', min: 0, step: '0.5' },
        { name: 'annual_leave_earned_months', label: '이달 만근 여부', type: 'select', required: true, options: [['0', '아니요'], ['1', '예 (이달 만근, 연차 발생)']] },
        { name: 'zero_ok', label: '주휴 시간 또는 공제액이 0인 것이 맞습니다 (0으로 계산)', type: 'checkbox', full: true },
      ],
      submitLabel: '계산',
      onSubmit: async (v) => {
        // 기본값 0을 그대로 두고 계산하면 틀린 금액이 저장되므로, 0이면 담당자가 확인했는지 묻는다.
        // 확정 보험료를 쓰는 경우 공제액은 보험료 외 기타 공제라 0이 흔하므로 주휴 시간만 본다.
        const zeros = [
          Number(v.weekly_holiday_hours) === 0 && '주휴 시간',
          v.insurance_mode === 'manual' && Number(v.worker_deductions) === 0 && '근로자 공제액',
        ].filter(Boolean)
        if (zeros.length && !v.zero_ok) throw new Error(`${zeros.join('·')}이 0입니다. 맞으면 아래 "0인 것이 맞습니다"를 체크한 뒤 다시 계산하세요.`)
        // 같은 부서로 다시 계산하면 지난 계산에서 승인한 수당(부대경비 등)을 그대로 이어서 보낸다
        const allowances = one && one.department_code === v.department_code ? one.allowances || [] : []
        await api.post(`/api/payroll/${p.participation_id}/calculate`, {
          work_month: scope.work_month,
          insurance_mode: v.insurance_mode,
          annual_leave_opening_hours: v.annual_leave_opening_hours || '0',
          annual_leave_earned_months: Number(v.annual_leave_earned_months),
          department_adjustments: [{
            department_code: v.department_code, weekly_holiday_hours: v.weekly_holiday_hours, unused_annual_leave_hours: v.unused_annual_leave_hours,
            worker_deductions: v.worker_deductions, employer_contributions: v.employer_contributions, allowances,
          }],
        })
        done()
        return '계산했습니다.'
      },
    })
  }

  // 원천 자료만 바뀐 경우: 지난 입력값 그대로 서버에 다시 계산을 요청한다
  const recalcSame = () => open({
    title: <>{p.name} {scope.work_month} 다시 계산</>,
    intro: '근태·계약·규칙 같은 원천 자료는 새로 읽고, 주휴 시간·공제액 같은 조정값은 지난 계산에 입력한 값을 그대로 씁니다.',
    submitLabel: '지난 입력값으로 다시 계산',
    onSubmit: async () => { await api.post(`/api/payroll/${p.participation_id}/calculate`, prevInput); done(); return '다시 계산했습니다.' },
  })

  return (
    <Modal wide title={<>{p.name} · {scope.work_month} 급여</>} onClose={onClose}
      footer={<>
        {can && d && prevInput && <button className="btn" onClick={recalcSame}>지난 입력값으로 다시 계산</button>}
        {can && <button className="btn primary" disabled={d?.payment_locked} onClick={calc}>{d ? '값을 고쳐 다시 계산' : '계산'}</button>}
      </>}>
      {r.error?.status === 404 ? <div className="alert info">아직 계산하지 않았습니다.</div> : <ErrorBox error={r.error} />}
      {d && (
        <>
          {d.payment_locked && <div className="alert warn">지급이 잠겨 다시 계산할 수 없습니다.</div>}
          {d.needs_recalculation && <div className="alert warn">원천 자료가 바뀌어 다시 계산해야 합니다: {d.recalculation_reasons.map((c) => label(RECALC_REASON, c)).join(', ')}</div>}
          {snap.warnings?.map((w, i) => <div key={i} className="alert info">{w.message}</div>)}
          <div className="grid grid-4" style={{ marginBottom: 16 }}>
            <Stat label="총지급" value={num(snap.amounts.gross_pay)} unit="원" />
            <Stat label="공제" value={num(snap.amounts.worker_deductions)} unit="원" />
            <Stat label="실지급" value={num(snap.amounts.net_pay)} unit="원" />
            <Stat label="연차 잔여" value={num(snap.annual_leave.remaining_hours)} unit="시간" />
          </div>
          <Tabs value={view} onChange={setView} tabs={[['why', '계산 근거'], ['dept', '부서별 금액']]} />
          {view === 'why' ? <PayrollBreakdown snap={snap} /> : (
            <div className="card">
              <Table rows={snap.departments} columns={[{ key: 'department_code', label: '부서' }, { key: 'work_hours', label: '근무시간', num: true }, { key: 'absent_days', label: '결근', num: true }, ...AMOUNT_COLS]} />
            </div>
          )}
        </>
      )}
      {modal}
    </Modal>
  )
}

const RULE_FIELDS = [
  { name: 'version', label: '규칙 이름', required: true, placeholder: '2026 기준' },
  { name: 'wage_mode', label: '시급 방식', type: 'select', required: true, options: [['contract', '계약 시급'], ['fixed', '고정 시급']] },
  { name: 'minimum_hourly_wage', label: '최저 시급(원)', type: 'number', min: 0, required: true },
  { name: 'hourly_wage', label: '고정 시급(원)', type: 'number', min: 0, hint: '고정 시급 방식일 때' },
  { name: 'rounding', label: '반올림', type: 'select', required: true, options: [['half_up', '반올림'], ['down', '내림'], ['up', '올림']] },
  { name: 'rounding_unit', label: '반올림 단위', type: 'select', required: true, options: [['1', '1원'], ['10', '10원'], ['100', '100원']] },
  { name: 'annual_leave_days_per_month', label: '월 연차 발생일', type: 'number', min: 0, step: '0.5', required: true },
  { name: 'annual_leave_carryover_limit_hours', label: '연차 이월 한도(시간)', type: 'number', min: 0 },
  { name: 'weekly_holiday_days_per_week', label: '주휴 상한 일수', type: 'number', min: 0, step: '0.1' },
  { name: 'weekly_holiday_weekday', label: '주휴 귀속 요일', type: 'select', options: '월화수목금토일'.split('').map((d, i) => [String(i), d]) },
  { name: 'settle_unused_annual_leave', label: '미사용 연차 정산', type: 'checkbox', full: true },
  { name: 'basis', label: '근거', type: 'textarea', required: true, full: true },
]

function Rules() {
  const { scope, user } = useApp()
  const can = canEdit(user.role)
  const depts = useDeptNames()
  const [modal, open] = useModal()
  const year = Number(scope.work_month.slice(0, 4))
  const rules = useApi(scope.project_code ? '/api/payroll/rules' : null, { project_code: scope.project_code, year })
  if (!scope.project_code) return <div className="alert info">상단에서 사업을 선택하세요.</div>
  const toBody = (v) => clean({ ...v, rounding_unit: Number(v.rounding_unit), weekly_holiday_weekday: v.weekly_holiday_weekday === undefined ? undefined : Number(v.weekly_holiday_weekday), settle_unused_annual_leave: !!v.settle_unused_annual_leave, hourly_wage: v.hourly_wage || null })

  const create = () => open({
    title: '계산 규칙 등록', cols: true,
    intro: '적용월부터 그해 말까지 사용하며 더 늦은 규칙이 있으면 교체됩니다.',
    initial: { effective_month: scope.work_month, wage_mode: 'contract', rounding: 'down', rounding_unit: '10', annual_leave_days_per_month: 1, weekly_holiday_days_per_week: 1, weekly_holiday_weekday: '6' },
    fields: [{ name: 'effective_month', label: '적용월', type: 'month', required: true }, ...RULE_FIELDS],
    onSubmit: async (v) => { await api.post('/api/payroll/rules', { ...toBody(v), project_code: scope.project_code }); rules.reload() },
  })
  const edit = (r) => open({
    title: `${r.effective_month} 규칙 수정`, cols: true,
    intro: '계산에 사용된 규칙은 수정할 수 없으니 새 적용월의 규칙으로 등록하세요.',
    initial: { ...r, rounding_unit: String(r.rounding_unit), weekly_holiday_weekday: String(r.weekly_holiday_weekday) },
    fields: [...RULE_FIELDS, REASON],
    onSubmit: async (v) => {
      const { id, revision, project_code, effective_month, ...rest } = toBody(v) // eslint-disable-line no-unused-vars
      await api.put(`/api/payroll/rules/${r.id}`, { ...rest, expected_revision: r.revision })
      rules.reload()
    },
  })

  return (
    <Card title={`${projName(depts, scope.project_code)} · ${year}년 규칙`} actions={can && <button className="btn primary sm" onClick={create}>규칙 등록</button>}>
      {/* 행을 누르면 바로 수정 창이 열려 규칙을 잘못 바꾸기 쉬워, 수정은 버튼으로만 연다 */}
      <Table {...rules} rows={rules.data} empty="등록된 규칙이 없습니다." emptyHint="규칙이 없으면 이 연도의 급여를 계산할 수 없습니다." columns={[
        { key: 'effective_month', label: '적용월' }, { key: 'version', label: '이름' },
        { key: 'wage_mode', label: '시급 방식', render: (r) => (r.wage_mode === 'fixed' ? `고정 ${won(r.hourly_wage)}` : '계약 시급') },
        { key: 'minimum_hourly_wage', label: '최저 시급', num: true, render: (r) => won(r.minimum_hourly_wage) },
        { key: 'annual_leave_days_per_month', label: '월 연차', num: true },
        { key: 'revision', label: '수정 횟수', num: true },
        can && { key: 'a', label: '', sort: false, render: (r) => <button className="btn sm" onClick={() => edit(r)} aria-label={`${r.effective_month} 규칙 수정`}>수정</button> },
      ].filter(Boolean)} />
      {modal}
    </Card>
  )
}
