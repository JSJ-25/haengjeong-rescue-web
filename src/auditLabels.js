// 감사 로그 '변경 내용'에 나오는 서버 필드 이름의 한글 이름. 목록에 없는 필드는 영어 그대로 보인다.
export const AUDIT_FIELD = {
  // 사람·참여
  name: '이름', person_name: '성명', resident_num: '주민번호', resident_num_masked: '주민번호(가림)', phone: '휴대전화', mobile: '휴대전화',
  bank_name: '은행', bank_account: '계좌번호', account_holder: '예금주', has_bank_account: '계좌 있음',
  person_id: '사람', participation_id: '참여자', participation_ids: '참여자', replaced_participation_id: '대체 대상 참여자', replaced_by: '대체 인력', replaces: '대체 대상',
  project_code: '사업', project_codes: '사업', department_code: '부서', department_codes: '부서', department_name: '부서 이름', project_name: '사업 이름',
  start_date: '시작일', end_date: '종료일', placement_start: '배치 시작일', placement_end: '배치 종료일', participation_start: '참여 시작일', participation_end: '참여 종료일',
  first_hire_date: '최초 입사일', last_work_date: '마지막 근무일', exit_reason: '퇴사 사유', reparticipation: '재참여',
  unit_wage: '단가', hourly_wage: '시급', daily_wage: '일급', contract_unit_wage: '계약 단가', contract_hours: '계약 시간', wage_mode: '급여 방식',
  // 출결
  kind: '종류', work_date: '근무일', work_month: '업무월', status: '상태', note: '메모', remark: '비고', entered_by: '입력한 사람',
  early_leave_hours: '조퇴 시간', worked_hours: '근무 시간', paid_hours: '유급 시간', work_hours: '근무 시간', work_days: '근무일수', absent_days: '결근일수',
  // 급여·정산
  snapshot: '계산 상세', read_only_snapshot: '계산 상세', rule_snapshot: '규칙 상세', expected_pay: '예상 지급액', unused_annual_leave_pay: '미사용 연차 수당',
  base_pay: '기본급', holiday_pay: '휴일 수당', weekly_holiday_pay: '주휴 수당', leave_pay: '휴가 수당', allowance_pay: '수당', leader_allowance: '반장 수당',
  gross_pay: '총지급액', net_pay: '실지급액', deduction_total: '공제 합계', monthly_pay: '월 보수', amount: '금액', amounts: '금액',
  settlement_kind: '정산 종류', calculated_at: '계산 시각', calculation_version: '계산 버전', payment_date: '지급일', payment_locked: '지급 잠금',
  needs_recalculation: '재계산 필요', recalculation_reasons: '재계산 사유', effective_year: '적용 연도', effective_date: '적용일', effective_month: '적용 월',
  // 제출·검증·마감
  stage: '단계', deadline_id: '마감 일정', deadline_schedule_id: '마감 일정', due_date: '마감일', scheduled_date: '예정일', final_reminder_date: '최종 독촉일',
  work_status: '업무 상태', work_revision: '업무 수정 번호', schedule_revision: '일정 수정 번호', revision: '수정 번호', version: '버전',
  recipient_id: '받는 사람', notification_id: '알림', read_at: '읽은 시각', sent_at: '보낸 시각',
  submission_id: '제출', submission_status: '제출 상태', submitted_at: '제출 시각', approver_id: '승인한 사람', decision: '결정', reason: '사유',
  official_doc_no: '공문 번호', is_resolved: '해결됨', resolved_at: '해결 시각', resolved_by: '해결한 사람', resolution: '처리 방법', issue_type: '오류 종류',
  field: '항목', value: '값', row_id: '행', row_index: '행 번호', blocking: '반영 막음',
  // 4대보험·양식
  insurance_type: '보험 종류', attribution_month: '귀속월', attribution_period: '귀속 기간', reconcile_status: '분류', review_reason: '확인 사유',
  workplace_code: '사업장관리번호', agency_group: '공단', agency_code: '기관', charge_month: '부과월', is_refund: '환급',
  worker_share: '근로자 부담', employer_share: '사용자 부담', report_date: '신고 기준일', reported: '신고 완료',
  format_code: '양식', export_format_code: '양식', filename: '파일 이름', original_filename: '원래 파일 이름', file_password: '파일 암호',
  // 계정
  username: '아이디', role: '역할', scopes: '담당 범위', pii_access: '개인정보 권한', is_active: '사용', locked: '잠금', must_change_password: '비밀번호 변경 필요',
  password: '비밀번호', is_void: '무효', doc_type: '문서 종류', sign_method: '서명 방법', signed_document_id: '서명 문서',
  confirmed_revision: '확인한 수정 번호',
  created_at: '만든 시각', completed_at: '완료 시각', completed_by: '완료한 사람', confirmed_at: '확정 시각', confirmed_by: '확정한 사람', title: '제목', message: '내용',
  // 제출·엑셀 반영·변경 감지 기록
  id: '번호', rows: '행 수', issues: '오류 수', confirmed_issues: '확인한 오류', content_hash: '파일 확인값', source: '입력 경로', file_id: '파일', version_id: '제출 버전',
  doc_version: '문서 차수', fields: '바뀐 항목', changes: '변경 내용', department: '부서', period: '기간', has_unconfirmed_changes: '확인 안 한 변경 있음',
  // 인건비 계산 기록
  input: '계산 입력값', warnings: '경고', attendance: '출결', departments: '부서별 금액', annual_leave: '연차', server_policy: '서버 기준',
  carryover_check: '이월 점검', linked_insurance: '연결된 보험료', excluded_attendance: '제외한 출결', source_fingerprints: '원천 자료 확인값',
  weekly_holiday_limits: '주휴 한도', attendance_check_until: '출결 확인 기준일', applied_insurance_allocations: '적용한 보험료 배분',
  monthly_payroll_id: '월 급여', calculation_audit_id: '계산 기록', paid_leave_pay: '유급휴가 수당', paid_amounts: '지급액', adjustments: '조정',
  // 계산 규칙
  basis: '기준', rounding: '반올림 방식', rounding_unit: '반올림 단위', minimum_hourly_wage: '최저 시급', weekly_holiday_weekday: '주휴 요일',
  settle_unused_annual_leave: '미사용 연차 정산', annual_leave_days_per_month: '월 연차 일수', weekly_holiday_days_per_week: '주당 주휴 일수',
  annual_leave_carryover_limit_hours: '연차 이월 한도(시간)', calendar_year: '연도', valid_from: '적용 시작', valid_through: '적용 끝', valid_until: '유효 기한',
  // 4대보험 고지·배분·신고
  evidence: '근거', duplicate_of_id: '중복 원본', insurance_record_id: '보험 고지 행', format: '양식', total: '합계', zero_rows: '0원 행', not_target: '대상 아님',
  needs_review: '확인 필요', unidentified: '식별 안 됨', other_project: '다른 사업분', unallocated_amount: '배분 안 된 금액', cancelled_on: '취소일',
  report_kind: '신고 종류', period_start: '기간 시작', period_end: '기간 끝', insurances: '보험', contract_worker: '계약직', job_codes: '직종 코드',
  default_job_code: '기본 직종 코드', health_acquisition_code: '건강보험 취득 부호', health_loss_code: '건강보험 상실 부호',
  pension_acquisition_code: '국민연금 취득 부호', pension_loss_code: '국민연금 상실 부호', pension_pay_option: '국민연금 납부 여부',
  employment_loss_code: '고용보험 상실 사유', employment_loss_detail: '고용보험 상실 상세', settlement_codes: '정산 부호',
  // 출력·마감·스캔 대조·제출 위임
  export_file_id: '출력 파일', generated_at: '만든 시각', advance_days: '미리 알림 일수', request_date: '요청일', confirmed: '확정',
  match_status: '대조 결과', extracted_val: '인식한 값',
  delegation_id: '위임', delegation_use_id: '위임 사용', delegate_id: '대리인', principal_id: '위임한 부서 담당자', granted_by: '위임을 준 사람',
  allowed_operation: '허용 작업', revoked_at: '철회 시각', revoked_by: '철회한 사람', revocation_reason: '철회 사유', actual_submitter_id: '실제 제출자',
}

// 감사 로그 값 중 다른 화면의 이름표에 없는 것(마감 독촉 단계, 입력 경로, 신고 종류, 양식 등)
export const AUDIT_VALUE = {
  request: '제출 요청', upcoming: '마감 임박', due: '오늘 마감', final_reminder: '최종 독촉',
  upload: '파일 업로드', web: '화면 입력', scan: '스캔', changed: '변경됨', submit: '제출',
  acquisition: '취득', loss: '상실', attendance_confirmation: '근무확인서', payment_claim: '청구서',
  nhis: '건강보험', nps: '국민연금', employment: '고용보험', accident: '산재보험', industrial: '산재보험',
  half_up: '반올림', contract: '계약 시급',
}
