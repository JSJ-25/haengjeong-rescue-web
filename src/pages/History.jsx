import { Alert, PageHead, Tabs, useApp, useUrlState } from '../ui'
import { ChangeList } from './Changes'
import { AuditLogs } from './Admin'
import { ADMIN, HEAD, OFFICER, isDeptRole } from '../roles'

// 변경·감사 이력: 부서 담당자·부서장은 우리 부서의 전월 대비 변경만(조회 전용),
// 시스템 관리자는 전체 부서의 변경과 감사 로그를 한곳에서 본다. 감사 로그 API는 관리자 전용이라 다른 역할에는 탭을 내지 않는다
export default function ChangeHistory() {
  const { user } = useApp()
  const admin = user.role === ADMIN
  const [tab, setTab] = useUrlState('view', 'changes')
  const dept = isDeptRole(user.role)
  return (
    <>
      <PageHead title="변경·감사 이력" desc={dept ? '우리 부서 자료 중 전월 확정 자료와 달라진 항목입니다. 계좌 변경 확인은 인건비 담당자가 합니다.' : '전월 대비 변경과 감사 로그를 함께 봅니다.'} />
      {admin && <Tabs value={tab} onChange={setTab} tabs={[['changes', '전월 대비 변경'], ['audit', '감사 로그']]} />}
      {dept && <Alert type="info">계좌·근로시간·시급 등이 전월과 달라지면 여기에 나옵니다. {user.role === HEAD ? '잘못된 값이면 승인 전에 반려해 부서 담당자가 고쳐 다시 제출하게 하세요.' : '잘못 입력한 값이면 ‘부서 자료 제출’에서 고쳐 다시 제출하세요.'}</Alert>}
      {admin && tab === 'audit' ? <AuditLogs embedded /> : <ChangeList readOnly={user.role !== OFFICER && !admin} />}
    </>
  )
}
