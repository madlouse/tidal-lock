// Each message means a distinct piece of work has finished. A worker
// failure can start the same tasks again on the page, never rewind progress.
export const stages=['decode','port','actors','frame','present']

export function milestones(report) {
  let position=0
  return stage=>{
    const next=stages.indexOf(stage)+1
    if(next<=position)return false
    position=next
    report(stage,position)
    return true
  }
}
