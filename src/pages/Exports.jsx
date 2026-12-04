import { useState } from 'react'
import { api } from '../api'
import { Badge, Card, PageHead, Table, Tabs, useApi, useApp, useDeptNames, deptField, projName, useModal, won, useUrlState } from '../ui'
import { formatName } from '../names'

const FILE_PATH = {
  'EX-01': '/api/exports/EX-01/file',
  'EX-02-ACQ': '/api/exports/EX-02/acquisition/file',
  'EX-02-LOSS': '/api/exports/EX-02/loss/file',
  'EX-03': '/api/exports/EX-03/file',
  'EX-04': '/api/exports/EX-04/file',
  'EX-05': '/api/exports/EX-05/file',
  'FN16-INSARANG': '/api/bulk-registration/FN16-INSARANG/file',
  'FN16-ILMOA': '/api/bulk-registration/FN16-ILMOA/file',
}
const PROJECT_ONLY = ['EX-01', 'EX-05']

export default function Exports() {
  const { scope, user } = useApp()
  // 주민번호가 들어가는 양식은 서버가 개인정보 출력 권한을 확인한다. 권한이 없는 계정은 누르기 전에 막고 이유를 보여 준다.
  // 관리자는 서버 설정(시연용 전체 역할)에 따라 가능할 수 있어 막지 않는다(서버가 최종 판단).
  const piiOk = user.role === 'system_admin' || (user.pii_access && user.role !== 'viewer')
  const depts = useDeptNames()
  const [modal, open] = useModal()
  const [tab, setTab] = useUrlState('tab', 'formats')
  const ex = useApi('/api/exports/formats')
  const bulk = useApi('/api/bulk-registration/formats')
  const formats = [...(ex.data || []), ...(bulk.data || []).map((f) => ({ ...f, contains_pii: true }))]

  const make = (f) => {
    const pii = f.contains_pii
    open({
      title: `${formatName(f.name)} 만들기`,
      intro: pii ? '주민번호가 들어가 출력 권한·사유·파일 암호가 필요하고 감사 로그에 남습니다.' : `${scope.project_code ? projName(depts, scope.project_code) : '조회 가능한 모든 사업'} · ${scope.work_month}`,
      initial: { department_code: scope.department_code },
      fields: [
        !PROJECT_ONLY.includes(f.code) && deptField(depts, scope.project_code, { hint: '고르지 않으면 사업 전체' }),
        pii && { name: 'reason', label: '출력 사유', required: true, type: 'textarea' },
        pii && { name: 'file_password', label: '파일 암호', type: 'password', required: true, hint: '8자 이상. 받는 사람에게 따로 전달하세요.' },
      ],
      submitLabel: '내려받기',
      onSubmit: async (v) => {
        if (f.code !== 'EX-05' && !scope.project_code) throw new Error('상단에서 사업을 선택하세요.')
        const body = f.code === 'EX-05'
          ? { work_month: scope.work_month, project_code: scope.project_code || null }
          : { project_code: scope.project_code, work_month: scope.work_month, department_code: v.department_code || null, reason: v.reason, file_password: v.file_password }
        const { name } = await api.download(FILE_PATH[f.code], body)
        return `${name} 파일을 내려받았습니다.`
      },
    })
  }

  return (
    <>
      <PageHead title="제출 양식 출력" desc={`공단·일모아·인사랑 제출 파일을 만듭니다. 기준: ${scope.project_code ? projName(depts, scope.project_code) : '사업 미선택'} · ${scope.work_month}`} />
      <Tabs value={tab} onChange={setTab} tabs={[['formats', '양식'], ['ex02', '자격 취득·상실 신고'], ['bulk', '일괄 등록 대상']]} />
      {tab === 'formats' && (
        <Card>
          <Table loading={ex.loading} error={ex.error} rows={formats} columns={[
                        { key: 'name', label: '양식', render: (r) => <><b title={r.code}>{formatName(r.name)}</b> {!r.confirmed && <span title="공식 양식이 확정되기 전의 임시 양식입니다. 제출처 양식과 다를 수 있습니다."><Badge v="needs_review">임시 양식</Badge></span>}</> },
            { key: 'effective_year', label: '기준 연도' },
            { key: 'pii', label: '개인정보', render: (r) => (r.contains_pii ? <Badge v="rejected">주민번호 포함</Badge> : '-') },
                        { key: 'a', label: '', render: (r) => (r.contains_pii && !piiOk
              ? <><button className="btn sm primary" disabled title="개인정보 출력 권한이 있는 계정만 만들 수 있습니다.">파일 만들기</button> <small className="muted">개인정보 권한 필요</small></>
              : <button className="btn sm primary" onClick={() => make(r)}>파일 만들기</button>) },
          ]} />
        </Card>
      )}
      {tab === 'ex02' && <Ex02 />}
      {tab === 'bulk' && <Bulk />}
      {modal}
    </>
  )
}

const EX02_KINDS = [['acquisition', '자격 취득', 'acquisitions'], ['loss', '자격 상실', 'losses']]

function Ex02() {
  const { scope } = useApp()
  const [modal, open] = useModal()
  // 신고 완료로 표시할 사람을 직접 고른다. 표시는 서버에서 취소할 수 없으므로 전원 일괄 표시는 두지 않는다.
  const [picked, setPicked] = useState({ acquisition: new Set(), loss: new Set() })
  const t = useApi(scope.project_code ? '/api/exports/EX-02/targets' : null, { project_code: scope.project_code, work_month: scope.work_month, department_code: scope.department_code })
  if (!scope.project_code) return <div className="alert info">상단에서 사업을 선택하세요.</div>

  const toggle = (kind, id, on) => setPicked((s) => {
    const n = new Set(s[kind])
    if (on) n.add(id); else n.delete(id)
    return { ...s, [kind]: n }
  })
  const pickAll = (kind, rows, on) => setPicked((s) => ({ ...s, [kind]: new Set(on ? rows.filter((r) => !r.reported).map((r) => r.participation_id) : []) }))

  const mark = (kind, title, rows) => {
    const chosen = rows.filter((r) => !r.reported && picked[kind].has(r.participation_id))
    if (!chosen.length) return
    const names = chosen.map((r) => r.name)
    open({
      title: `${title} 신고 완료 표시`, danger: true,
      intro: [
        `아래 ${chosen.length}명을 공단 ${title} 신고 완료로 표시합니다.`,
        names.slice(0, 20).join(', ') + (names.length > 20 ? ` 외 ${names.length - 20}명` : ''),
        '완료로 표시하면 이후 신고 파일에서 빠지고, 이 화면에서 취소할 수 없습니다. 공단 신고를 실제로 마친 사람만 표시하세요.',
      ].join('\n'),
      submitLabel: `${chosen.length}명 신고 완료 표시`,
      onSubmit: async () => {
        await api.post('/api/exports/EX-02/reports', { kind, participation_ids: chosen.map((r) => r.participation_id) })
        setPicked((s) => ({ ...s, [kind]: new Set() }))
        t.reload()
        return `${chosen.length}명을 신고 완료로 표시했습니다.`
      },
    })
  }

  const cols = (kind, rows) => [
    {
      key: 'pick', sort: false,
      label: <input type="checkbox" aria-label="미신고자 모두 선택" disabled={!rows.some((r) => !r.reported)}
        checked={rows.some((r) => !r.reported) && rows.filter((r) => !r.reported).every((r) => picked[kind].has(r.participation_id))}
        onChange={(e) => pickAll(kind, rows, e.target.checked)} />,
      render: (r) => (r.reported ? null : <input type="checkbox" aria-label={`${r.name} 선택`} checked={picked[kind].has(r.participation_id)} onChange={(e) => toggle(kind, r.participation_id, e.target.checked)} />),
    },
    { key: 'name', label: '성명', render: (r) => <><b>{r.name}</b> <span className="rrn">{r.resident_num_masked}</span></> },
    { key: 'department_code', label: '부서' },
    { key: 'report_date', label: '신고 기준일' },
    { key: 'monthly_pay', label: '월 보수', num: true, render: (r) => won(r.monthly_pay) },
    { key: 'missing', label: '빠진 칸', render: (r) => (r.missing_fields.length ? <Badge v="rejected">{r.missing_fields.join(', ')}</Badge> : '-') },
    { key: 'reported', label: '신고', render: (r) => (r.reported ? <Badge v="completed">완료</Badge> : <Badge v="not_submitted">미신고</Badge>) },
  ]
  return (
    <>
      <div className="alert info">파일을 만든 것만으로는 신고 완료가 아닙니다. 공단 신고를 마친 사람을 골라 완료로 표시하세요. 완료 표시는 취소할 수 없습니다.</div>
      {EX02_KINDS.map(([kind, title, key]) => {
        const rows = t.data?.[key] || []
        const n = rows.filter((r) => !r.reported && picked[kind].has(r.participation_id)).length
        return (
          <Card key={kind} title={`${title} 신고 대상`} actions={<button className="btn sm" onClick={() => mark(kind, title, rows)} disabled={!n}>{n ? `선택한 ${n}명 신고 완료 표시` : '신고 완료로 표시할 사람을 고르세요'}</button>}>
            <Table {...t} rows={t.data?.[key]} columns={cols(kind, rows)} empty="대상이 없습니다." />
          </Card>
        )
      })}
      {modal}
    </>
  )
}

function Bulk() {
  const { scope } = useApp()
  const [code, setCode] = useState('FN16-INSARANG')
  const t = useApi(scope.project_code ? `/api/bulk-registration/${code}/targets` : null, { project_code: scope.project_code, work_month: scope.work_month, department_code: scope.department_code })
  if (!scope.project_code) return <div className="alert info">상단에서 사업을 선택하세요.</div>
  const cols = [
    { key: 'name', label: '성명', render: (r) => <><b>{r.name}</b> {r.reparticipation && <Badge v="x">재참여</Badge>}</> },
    { key: 'department_code', label: '부서' },
    { key: 'p', label: '기간', render: (r) => `${r.start_date} ~ ${r.end_date || ''}` },
    { key: 'missing', label: '빠진 필수 항목', render: (r) => (r.missing_fields.length ? <Badge v="rejected">{r.missing_fields.join(', ')}</Badge> : '-') },
    { key: 'manual', label: '수기 입력', render: (r) => r.manual_items.filter((m) => !m.value).map((m) => m.title).join(', ') || '-' },
  ]
  return (
    <>
      <div className="filters" style={{ marginBottom: 12 }}>
        <select className="input sm" value={code} onChange={(e) => setCode(e.target.value)} aria-label="양식">
          <option value="FN16-INSARANG">인사랑</option><option value="FN16-ILMOA">일모아</option>
        </select>
      </div>
      <Card title="신규 등록 대상"><Table {...t} rows={t.data?.new} columns={cols} empty="대상이 없습니다." /></Card>
      <Card title="퇴사 처리 대상"><Table {...t} rows={t.data?.exited} columns={cols} empty="대상이 없습니다." /></Card>
    </>
  )
}
