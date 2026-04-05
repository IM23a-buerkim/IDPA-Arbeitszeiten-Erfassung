import { supabase } from './supabaseClient.js'

let projekte = []
let deleteCallback = null

document.addEventListener('DOMContentLoaded', () => {
  ladeProjekte()
  bindEvents()
})

function bindEvents() {
  document.getElementById('btnNeuesProjekt').addEventListener('click', () => openProjektModal())

  document.getElementById('closeProjekt').addEventListener('click', closeProjektModal)
  document.getElementById('cancelProjekt').addEventListener('click', closeProjektModal)
  document.getElementById('saveProjekt').addEventListener('click', saveProjekt)

  document.getElementById('closeDelete').addEventListener('click', closeDeleteModal)
  document.getElementById('cancelDelete').addEventListener('click', closeDeleteModal)
  document.getElementById('confirmDelete').addEventListener('click', () => {
    if (deleteCallback) deleteCallback()
    closeDeleteModal()
  })

  document.getElementById('modalProjekt').addEventListener('click', e => {
    if (e.target.id === 'modalProjekt') closeProjektModal()
  })
  document.getElementById('modalDelete').addEventListener('click', e => {
    if (e.target.id === 'modalDelete') closeDeleteModal()
  })
}

async function ladeProjekte() {
  const liste = document.getElementById('projektListe')
  liste.innerHTML = '<div class="loading">Lade Projekte...</div>'

  const { data, error } = await supabase
    .from('Projekt')
    .select(`
      id,
      Name,
      Beschreibung,
      Zeiten (id, Start_Zeit, Stunden)
    `)
    .order('Name')

  if (error) {
    liste.innerHTML = '<div class="loading">Fehler beim Laden.</div>'
    showToast('Fehler: ' + error.message, 'error')
    return
  }

  projekte = data
  renderProjekte(data)
}

function renderProjekte(data) {
  const liste = document.getElementById('projektListe')

  if (!data || data.length === 0) {
    liste.innerHTML = '<div class="empty">Noch keine Projekte. Erstelle dein erstes Projekt!</div>'
    return
  }

  liste.innerHTML = ''
  data.forEach(projekt => {
    const totalStunden = ((projekt.Zeiten || []).reduce((sum, z) => sum + (z.Stunden || 0), 0)).toFixed(2)
    const item = document.createElement('div')
    item.className = 'projekt-item'
    item.dataset.id = projekt.id

    item.innerHTML = `
      <div class="projekt-header">
        <span class="projekt-chevron">-</span>
        <span class="projekt-name">${escHtml(projekt.Name)}</span>
        <span class="projekt-beschreibung-small">${escHtml(projekt.Beschreibung || '')}</span>
        <span class="projekt-total">${totalStunden}h</span>
        <div class="projekt-actions">
          <button class="btn-icon danger" onclick="event.stopPropagation(); deleteProjektConfirm(${projekt.id}, '${escHtml(projekt.Name)}')">🗑</button>
        </div>
      </div>
      <div class="projekt-body">
        <div class="projekt-body-inner">
          ${renderZeitenTabelle(projekt.Zeiten || [], projekt.id)}
        </div>
      </div>
    `

    // Accordion toggle
    item.querySelector('.projekt-header').addEventListener('click', () => {
      item.classList.toggle('open')
    })

    liste.appendChild(item)
  })
}

function renderZeitenTabelle(zeiten, projektId) {
  if (zeiten.length === 0) {
    return '<div class="no-zeiten">Noch keine Zeiteinträge für dieses Projekt.</div>'
  }

  const sorted = [...zeiten].sort((a, b) => new Date(b.Start_Zeit) - new Date(a.Start_Zeit))

  const rows = sorted.map(z => {
    const datum = formatDatum(z.Start_Zeit)
    return `
      <tr>
        <td class="col-datum">${datum}</td>
        <td class="col-stunden">${z.Stunden}h</td>
      </tr>
    `
  }).join('')

  return `
    <table class="zeiten-table">
      <thead>
        <tr>
          <th class="col-datum">Datum & Startzeit</th>
          <th class="col-stunden">Stunden</th>
          <th class="col-actions"></th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `
}

function openProjektModal(projekt = null) {
  document.getElementById('projektEditId').value = projekt ? projekt.id : ''
  document.getElementById('projektName').value = projekt ? projekt.Name : ''
  document.getElementById('projektBeschreibung').value = projekt ? (projekt.Beschreibung || '') : ''
  document.getElementById('modalProjektTitel').textContent = projekt ? 'Projekt bearbeiten' : 'Neues Projekt'
  document.getElementById('modalProjekt').classList.remove('hidden')
  document.getElementById('projektName').focus()
}

function closeProjektModal() {
  document.getElementById('modalProjekt').classList.add('hidden')
}

async function saveProjekt() {
  const name = document.getElementById('projektName').value.trim()
  const beschreibung = document.getElementById('projektBeschreibung').value.trim()
  const editId = document.getElementById('projektEditId').value

  if (!name) { showToast('Name ist erforderlich', 'error'); return }

  if (editId) {
    const { error } = await supabase
      .from('Projekt')
      .update({ Name: name, Beschreibung: beschreibung || null })
      .eq('id', editId)

    if (error) { showToast('Fehler: ' + error.message, 'error'); return }
    showToast('Projekt aktualisiert', 'success')
  } else {
    const { error } = await supabase
      .from('Projekt')
      .insert({ Name: name, Beschreibung: beschreibung || null })

    if (error) { showToast('Fehler: ' + error.message, 'error'); return }
    showToast('Projekt erstellt', 'success')
  }

  closeProjektModal()
  ladeProjekte()
}

window.deleteProjektConfirm = function(id, name) {
  document.getElementById('deleteMessage').textContent = `Projekt "${name}" wirklich löschen? Alle Zeiteinträge werden ebenfalls gelöscht.`
  deleteCallback = () => deleteProjekt(id)
  document.getElementById('modalDelete').classList.remove('hidden')
}

async function deleteProjekt(id) {
  await supabase.from('Zeiten').delete().eq('Projekt_id', id)
  await supabase.from('Projekt_Person').delete().eq('Projekt_id', id)

  const { error } = await supabase.from('Projekt').delete().eq('id', id)
  if (error) { showToast('Fehler: ' + error.message, 'error'); return }

  showToast('Projekt gelöscht', 'success')
  ladeProjekte()
}

function closeDeleteModal() {
  document.getElementById('modalDelete').classList.add('hidden')
  deleteCallback = null
}

function formatDatum(isoString) {
  const d = new Date(isoString)
  return d.toLocaleString('de-CH', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  })
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

let toastTimeout
function showToast(msg, type = 'success') {
  const toast = document.getElementById('toast')
  toast.textContent = msg
  toast.className = `toast ${type}`
  clearTimeout(toastTimeout)
  toastTimeout = setTimeout(() => { toast.className = 'toast hidden' }, 3000)
}