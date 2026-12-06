import { useMemo, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { api } from '../api'
import { Alert, Badge, Dropzone, Modal, num, projName, won } from '../ui'
import { FIELD_LABEL, ImportError, TEMPLATE_HEADER, buildRows, maskRrn, missingRequired, pickSheet, readSheets } from '../participantImport'

// 참여자 엑셀 일괄등록 (FN-01). 서버에 일괄등록 API가 없어 파일을 화면에서 읽고, 등록 가능한 행만 한 명씩 POST /api/participants로 등록한다.
// 같은 파일을 다시 올려도 이미 등록된 사람은 서버가 '기간이 겹치는 참여'로 막으므로 '이미 등록됨'으로 보고 넘어간다.
// 주민등록번호는 이 창의 메모리에서만 다루고 화면에는 가려서 보인다(저장소·로그에 남기지 않는다).
const ACCEPT = '.xlsx,.csv'
const ALREADY = /기간이 겹치는 참여/

const downloadTemplate = () => {
  const blob = new Blob(['﻿' + TEMPLATE_HEADER.join(',') + '\r\n'], { type: 'text/csv;charset=utf-8' })
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: '참여자_일괄등록_양식.csv' })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 0)
}

export default function ParticipantImport({ scope, depts, onClose, onDone }) {
  const project = scope.project_code
  const deptList = useMemo(() => (depts?.list || []).filter((d) => d.project_code === project), [depts, project])
  const fallbackDept = deptList.some((d) => d.department_code === scope.department_code) ? scope.department_code : ''
  const [file, setFile] = useState(null)
  const [read, setRead] = useState(null) // { sheet, header } | { error }
  const [reading, setReading] = useState(false)
  const [useFallback, setUseFallback] = useState(false)
  const [run, setRun] = useState(null) // { done, total, ok: [], already: [], failed: [], running }

  const pick = async (f) => {
    setFile(f)
    setRead(null)
    setRun(null)
    setUseFallback(false)
    setReading(true)
    try {
      const found = pickSheet(await readSheets(f))
      setRead(found || { error: '성명·주민등록번호 열을 찾지 못했습니다. 위 10행 안에 머리글(성명, 주민등록번호 등)이 있어야 합니다.' })
    } catch (e) {
      setRead({ error: e instanceof ImportError ? e.message : '파일을 읽지 못했습니다. 엑셀에서 .xlsx로 다시 저장해 올려 주세요.' })
    } finally { setReading(false) }
  }

  const built = useMemo(() => (read?.sheet ? buildRows({ ...read, depts: deptList, project, fallbackDept, useFallback }) : null), [read, deptList, project, fallbackDept, useFallback])
  const rows = built?.rows || []
  const ready = rows.filter((r) => r.body)
  const bad = rows.length - ready.length
  const unknownDept = rows.some((r) => r.deptRaw && !deptList.some((d) => d.department_name.replace(/\s+/g, '') === r.deptRaw.replace(/\s+/g, '') || d.department_code === r.deptRaw))
  const missing = read?.header ? missingRequired(read.header) : []
  const running = !!run?.running

  const register = async (list) => {
    const st = { done: 0, total: list.length, ok: [], already: [], failed: [], running: true }
    setRun({ ...st })
    for (const r of list) {
      try {
        await api.post('/api/participants', r.body)
        st.ok.push(r)
      } catch (e) {
        if (e.status === 409 && ALREADY.test(e.message)) st.already.push(r)
        else st.failed.push({ ...r, msg: e.status === 403 ? '이 사업에 등록할 권한이 없습니다' : e.message })
        if (e.status === 401) { st.done++; break }
      }
      st.done++
      setRun({ ...st, ok: [...st.ok], already: [...st.already], failed: [...st.failed] })
    }
    setRun({ ...st, running: false })
    if (st.ok.length) onDone()
  }

  const close = () => { if (!running) onClose() }
  const deptName = (code) => deptList.find((d) => d.department_code === code)?.department_name ?? code
  const listOf = (xs) => xs.slice(0, 10).map((r) => `${r.n}행 ${r.name}${r.msg ? `(${r.msg})` : ''}`).join(', ') + (xs.length > 10 ? ` 외 ${xs.length - 10}명` : '')

  const footer = run && !running ? (
    <>
      {run.failed.length > 0 && <button className="btn" onClick={() => register(run.failed)}>실패한 {num(run.failed.length)}명 다시 시도</button>}
      <button className="btn primary" onClick={onClose}>닫기</button>
    </>
  ) : (
    <>
      <button className="btn" onClick={close} disabled={running}>취소</button>
      <button className="btn primary" disabled={!ready.length || running || !project} aria-busy={running || undefined} onClick={() => register(ready)}>
        {running ? <><Loader2 size={15} className="spin" />등록하는 중</> : `${num(ready.length)}명 등록`}
      </button>
    </>
  )

  return (
    <Modal title="엑셀로 참여자 등록" sub={project ? `${projName(depts, project)}에 등록합니다` : undefined} onClose={close} wide footer={footer}>
      {!project ? <Alert type="warn">상단에서 등록할 사업을 먼저 고르세요.</Alert> : (
        <>
          <Alert type="info">
            {'참여자 명단 엑셀(.xlsx) 또는 CSV를 올리면 내용을 미리 보여 주고, 확인한 뒤 등록 가능한 사람만 한 명씩 등록합니다.\n'}
            {'필요한 열: 성명, 주민등록번호(13자리 전체), 참여 시작일, 1일 계약시간(근로시간), 시급. 부서·참여 종료일·계좌번호·휴대전화·최초 채용일은 있으면 씁니다.\n'}
            {'부서 산출내역 양식도 그대로 올릴 수 있습니다. 예전 형식(.xls)은 엑셀에서 .xlsx로 다시 저장해 올려 주세요.'}
            {' '}<button type="button" className="btn sm ghost" onClick={downloadTemplate}><Download size={14} />빈 양식(CSV)</button>
          </Alert>
          <div className="field" style={{ marginTop: 16 }} inert={running}>
            <Dropzone accept={ACCEPT} value={file} onChange={pick} />
          </div>
          {reading && <Alert type="info" style={{ marginTop: 12 }}>파일을 읽는 중입니다…</Alert>}
          {read?.error && <Alert type="error" style={{ marginTop: 12 }}>{read.error}</Alert>}
          {built && (
            <>
              <p className="muted" style={{ margin: '14px 0 6px', fontSize: 13.5 }}>
                {read.sheet.name ? `‘${read.sheet.name}’ 시트 · ` : ''}알아본 열: {Object.entries(read.header.cols).map(([f, c]) => `${FIELD_LABEL[f]}(${c.title})`).join(', ')}
              </p>
              {missing.length > 0 && <Alert type="warn">파일에 {missing.map((f) => FIELD_LABEL[f]).join(', ')} 열이 없어 모든 행이 오류로 표시됩니다. 열을 추가한 뒤 다시 올려 주세요.</Alert>}
              {unknownDept && (
                <label className="check" style={{ margin: '10px 0' }}>
                  <input type="checkbox" checked={useFallback} disabled={!fallbackDept || running || !!run} onChange={(e) => setUseFallback(e.target.checked)} />
                  {fallbackDept
                    ? `이 사업에 없는 부서 이름은 상단에서 고른 부서(${deptName(fallbackDept)})로 등록`
                    : '파일의 부서 이름이 이 사업에 없습니다. 상단에서 부서를 고르면 그 부서로 등록할 수 있습니다.'}
                </label>
              )}
              {run ? (
                run.running
                  ? <Alert type="info">등록하는 중입니다… {num(run.done)} / {num(run.total)}명 (이 창을 닫지 마세요)</Alert>
                  : (
                    <Alert type={run.failed.length ? 'warn' : run.ok.length ? 'success' : 'info'}>
                      {`${num(run.ok.length)}명을 등록했습니다.`}
                      {run.already.length > 0 && `\n이미 등록됨 ${num(run.already.length)}명(같은 사업에 기간이 겹치는 참여가 있어 건너뜀): ${listOf(run.already)}`}
                      {run.failed.length > 0 && `\n실패 ${num(run.failed.length)}명: ${listOf(run.failed)}`}
                      {run.done < run.total && `\n로그인이 만료되어 ${num(run.total - run.done)}명은 시도하지 못했습니다. 다시 로그인한 뒤 같은 파일을 올리면 이어서 등록됩니다.`}
                    </Alert>
                  )
              ) : !rows.length ? (
                <Alert type="warn">머리글 아래에 등록할 사람이 없습니다. 참여자 행을 채운 뒤 다시 올려 주세요.</Alert>
              ) : (
                <Alert type={bad ? 'warn' : 'success'}>
                  등록 가능 <b>{num(ready.length)}명</b>{bad > 0 && <>, 오류 <b>{num(bad)}명</b>(등록하지 않음)</>}{built.skipped > 0 && `, 합계·예시·빈 행 ${num(built.skipped)}줄 건너뜀`}.
                  {' '}오류가 있는 행은 원본 엑셀을 고쳐 다시 올리면 됩니다.
                </Alert>
              )}
              {rows.length > 0 && <div className="card" style={{ marginTop: 12 }}>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th className="num">행</th><th>성명</th><th>주민번호</th><th>부서</th><th>참여 기간</th><th className="num">계약시간</th><th className="num">시급</th><th>상태</th></tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => {
                        const res = run && (run.ok.includes(r) ? ['등록됨', 'green'] : run.already.includes(r) ? ['이미 등록됨', 'blue'] : run.failed.find((x) => x.n === r.n) ? [`실패: ${run.failed.find((x) => x.n === r.n).msg}`, 'red'] : null)
                        return (
                          <tr key={r.n}>
                            <td className="num">{r.n}</td>
                            <td>{r.name || '-'}</td>
                            <td><span className="rrn">{maskRrn(r.rrn)}</span></td>
                            <td>{r.dept ? deptName(r.dept) : (r.deptRaw || '-')}{r.deptNote && <div className="muted" style={{ fontSize: 12 }}>{r.deptNote}</div>}</td>
                            <td>{r.start || '-'} ~ {r.end || ''}</td>
                            <td className="num">{r.hours ?? '-'}</td>
                            <td className="num">{r.wage === null || Number.isNaN(r.wage) ? '-' : won(r.wage)}</td>
                            <td>{res ? <Badge v="x" tone={res[1]}>{res[0]}</Badge> : r.errors.length ? <span style={{ color: 'var(--danger)', fontSize: 13 }}>{r.errors.join(' · ')}</span> : <Badge v="x" tone="green">등록 가능</Badge>}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>}
            </>
          )}
        </>
      )}
    </Modal>
  )
}
