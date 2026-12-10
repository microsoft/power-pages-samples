import { invalidOpportunityCitation, opportunityCitationPath } from './lib/botRecordLinks'

const status = document.getElementById('partner-record-link-status')
const link = document.getElementById('partner-record-link')
if (!status || !(link instanceof HTMLAnchorElement)) throw new Error('The opportunity citation page is incomplete.')

const destination = opportunityCitationPath(window.location.search)
if (destination) {
  link.href = destination
  link.hidden = false
  window.location.replace(destination)
} else {
  status.textContent = invalidOpportunityCitation
  status.setAttribute('role', 'alert')
}
