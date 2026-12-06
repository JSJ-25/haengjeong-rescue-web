// 역할별로 보이는 화면과 할 수 있는 일. 권한은 서버가 최종 판단하고, 여기서는 쓸 수 없는 메뉴·버튼을 감춰 헛걸음(403)을 막는다.
// 서버 시연 설정 ADMIN_ALL_ROLES 가 켜져 있어 시스템 관리자도 부서 담당자·부서장 기능(제출·승인)을 쓸 수 있다.
export const STAFF = 'department_staff'
export const HEAD = 'department_head'
export const OFFICER = 'payroll_officer'
export const ADMIN = 'system_admin'
export const VIEWER = 'viewer'

export const isDeptRole = (role) => role === STAFF || role === HEAD
// 우리 부서 자료 입력·업로드·임시저장·제출
export const canSubmit = (role) => role === STAFF || role === ADMIN
// 제출본 승인·반려
export const canApprove = (role) => role === HEAD || role === ADMIN
// 업무 화면의 변경 작업(참여자 등록·수정, 계산·정산, 변경 확인, 오류 수정, 업로드, 일정 등). 조회자·알 수 없는 역할은 조회만
export const canEdit = (role) => role === OFFICER || role === ADMIN
// 주민번호 원문 조회: 출력 권한이 있어도 조회자는 안 된다 (서버 can_view_pii 와 같은 규칙)
export const canRevealPii = (user) => !!user?.pii_access && user.role !== VIEWER

// 로그인 직후 처음 보는 화면
export const homeOf = (role) => (role === STAFF ? '/submissions' : role === HEAD ? '/approvals' : role === VIEWER ? '/board' : MENU[role] ? '/' : '/notifications')

// 사이드바 묶음과 화면 경로. 순서대로 보인다
// 인건비 담당은 부서 제출 포털을 쓰지 않는다(제출·승인은 부서가 하고, 제출 상황은 제출 현황판에서 본다)
const OFFICE = [
  ['업무', ['/', '/participants']],
  ['자료 취합·검증', ['/ingest', '/validation', '/changes']],
  ['인건비·보험', ['/payroll', '/settlements', '/insurance']],
  ['제출·마감', ['/board', '/exports', '/deadlines']],
]
export const MENU = {
  [STAFF]: [['부서 업무', ['/submissions', '/history']]],
  [HEAD]: [['부서 업무', ['/submissions', '/approvals', '/history']]],
  [OFFICER]: OFFICE,
  // 조회자: 서버가 조회를 허용하는 화면만, 변경 버튼 없이 (대시보드·업로드·검증 수정·보험·양식 출력·마감 관리는 서버가 막는다)
  [VIEWER]: [
    ['업무', ['/participants']],
    ['자료 취합·검증', ['/submissions', '/changes']],
    ['인건비·보험', ['/payroll', '/settlements']],
    ['제출·마감', ['/board']],
  ],
  [ADMIN]: [
    ['업무', ['/', '/participants']],
    ['자료 취합·검증', ['/submissions', '/approvals', '/ingest', '/validation', '/changes']],
    ['인건비·보험', ['/payroll', '/settlements', '/insurance']],
    ['제출·마감', ['/board', '/exports', '/deadlines']],
    ['관리', ['/admin/users', '/admin/departments', '/history', '/admin/audit', '/admin/errors', '/admin/retention']],
  ],
}
// 알 수 없는 역할은 가장 좁게: 업무 메뉴 없이 알림만 (처음 화면도 알림)
export const menuOf = (role) => MENU[role] ?? []
// 이 역할 메뉴에 있는 화면인지. 메뉴에 없는 화면으로 가는 링크는 감추거나 다른 화면으로 돌린다
export const canOpen = (role, path) => menuOf(role).some(([, paths]) => paths.includes(path))
// 부서 제출을 보러 가는 곳: 제출 포털이 없는 역할(인건비 담당)은 제출 현황판(state: 현황판 상태 필터)
export const subsTo = (role, state) => (canOpen(role, '/submissions') ? '/submissions' : state ? `/board?state=${state}` : '/board')

// 부서 역할에게는 같은 화면을 하는 일에 맞는 이름으로 보여 준다
export const LABEL_FOR = { [STAFF]: { '/submissions': '부서 자료 제출' }, [HEAD]: { '/submissions': '부서 자료 제출' } }

// 부서 역할은 자기 부서만 본다. 계정의 담당 범위에서 사업·부서를 꺼낸다(범위가 하나면 그대로 고정)
export const ownScope = (user) => (user?.scopes ?? []).filter((s) => s.department_code)
