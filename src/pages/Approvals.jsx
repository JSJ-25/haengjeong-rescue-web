import { useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { Alert, Badge, Card, PageHead, Seg, Table, dt, num, useApi, useApp, useUrlState } from '../ui'
import { SubmissionDetail } from './Submissions'
import { HEAD } from '../roles'

// FN-10 부서장 승인함: 우리 부서 제출본 중 승인을 기다리는 것 → 내용 보기 → 승인(공문 번호)·반려(사유)
// 승인·반려 창과 서버 호출은 부서 제출 포털의 제출 상세를 그대로 쓴다
export default function Approvals() {
  const { scope, user } = useApp()
  const [sel, setSel] = useState(null)
  const [state, setState] = useUrlState('state', 'submitted')
  const list = useApi('/api/submissions', { project_code: scope.project_code, department_code: scope.department_code, work_month: scope.work_month })
  const all = list.data || []
  const waiting = all.filter((r) => r.latest.status === 'submitted')
  const rows = state === 'all' ? all : all.filter((r) => r.latest.status === state)
  return (
    <>
      <PageHead title="부서장 승인함" desc={`${user.role === HEAD ? '우리 부서' : '부서'} 제출본 중 승인을 기다리는 것을 확인하고 승인하거나 반려합니다. 행을 누르면 내용을 봅니다.`} />
      {!list.loading && Array.isArray(list.data) && (waiting.length
        ? <Alert type="warn"><b>{scope.work_month} 승인 대기 {waiting.length}건</b> · 내용을 확인한 뒤 승인하면 그 차수가 확정되어 잠깁니다. 반려하면 사유가 부서 담당자에게 전달됩니다.</Alert>
        : <Alert type="info">{scope.work_month} 업무월에 승인을 기다리는 제출이 없습니다.</Alert>)}
      <Card title="제출본" count={rows.length} actions={<Seg label="상태" value={state} onChange={setState} options={[['submitted', '승인 대기'], ['approved', '승인'], ['rejected', '반려'], ['all', '전체']]} />}>
        <Table
          {...list}
          rows={rows}
          onRow={(r) => setSel(r.id)}
          empty={state === 'submitted' ? '승인을 기다리는 제출이 없습니다.' : '해당하는 제출이 없습니다.'}
          emptyIcon={ClipboardCheck}
          emptyHint="부서 담당자가 제출하면 여기에 나옵니다."
          columns={[
            { key: 'department_code', label: '부서' },
            { key: 'work_month', label: '업무월' },
            { key: 'v', label: '차수', render: (r) => `${r.latest.version}차` },
            { key: 's', label: '상태', render: (r) => <Badge v={r.latest.status} /> },
            { key: 'rows', label: '인원', num: true, render: (r) => num(r.rows) },
            { key: 'open_issues', label: '미해결 오류', num: true, render: (r) => (r.open_issues ? <span style={{ color: 'var(--danger)' }}>{r.open_issues}</span> : 0) },
            { key: 'at', label: '제출 시각', render: (r) => dt(r.latest.submitted_at) },
          ]}
        />
      </Card>
      {sel && <SubmissionDetail id={sel} mode="approve" onClose={() => setSel(null)} onChanged={list.reload} />}
    </>
  )
}
