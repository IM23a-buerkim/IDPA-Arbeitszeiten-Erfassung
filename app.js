import {supabase} from './supabaseClient.js'

let projekte = []
let deleteCallback = null
let zeigeErledigt = false
let sortierung = 'neu-alt'
let aktuellerUser = null

document.addEventListener('DOMContentLoaded', async () => {
    const {data: {session}} = await supabase.auth.getSession()
    if (!session) {
        window.location.href = 'login.html';
        return
    }
    aktuellerUser = session.user

    ladeProjekte()
    bindEvents()
})

function bindEvents() {
    document.getElementById('btnNeuesProjekt').addEventListener('click', () => openProjektModal())

    document.getElementById('closeProjekt').addEventListener('click', closeProjektModal)
    document.getElementById('cancelProjekt').addEventListener('click', closeProjektModal)
    document.getElementById('saveProjekt').addEventListener('click', saveProjekt)

    document.getElementById('closeZeit').addEventListener('click', closeZeitModal)
    document.getElementById('cancelZeit').addEventListener('click', closeZeitModal)
    document.getElementById('saveZeit').addEventListener('click', saveZeit)

    document.getElementById('closeDelete').addEventListener('click', closeDeleteModal)
    document.getElementById('cancelDelete').addEventListener('click', closeDeleteModal)
    document.getElementById('confirmDelete').addEventListener('click', () => {
        if (deleteCallback) deleteCallback()
        closeDeleteModal()
    })

    document.getElementById('zeitStart').addEventListener('change', setzeMaxStundenBisMitternacht)

    document.getElementById('modalProjekt').addEventListener('click', e => {
        if (e.target.id === 'modalProjekt') closeProjektModal()
    })
    document.getElementById('modalZeit').addEventListener('click', e => {
        if (e.target.id === 'modalZeit') closeZeitModal()
    })
    document.getElementById('modalDelete').addEventListener('click', e => {
        if (e.target.id === 'modalDelete') closeDeleteModal()
    })

    document.getElementById('btnSortierung').addEventListener('click', () => {
        sortierung = sortierung === 'neu-alt' ? 'alt-neu' : 'neu-alt'
        document.getElementById('btnSortierung').textContent = sortierung === 'neu-alt' ? '↓ Neu–Alt' : '↑ Alt–Neu'
        renderProjekte(projekte)
    })

    document.getElementById('btnErledigt').addEventListener('click', () => {
        zeigeErledigt = !zeigeErledigt
        document.getElementById('btnErledigt').textContent = zeigeErledigt ? 'Alle' : '+ Erledigt'
        renderProjekte(projekte)
    })

    document.getElementById('btnLogout').addEventListener('click', async () => {
        await supabase.auth.signOut()
        window.location.href = 'login.html'
    })
}

async function ladeProjekte() {
    const liste = document.getElementById('projektListe')
    liste.innerHTML = '<div class="loading">Lade Projekte...</div>'

    const {data, error} = await supabase
        .from('Projekt')
        .select(`id, Name, Beschreibung, erstellt, erledigt, Zeiten (id, Start_Zeit, Stunden)`)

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

    const offene = data.filter(p => !p.erledigt)
    const erledigte = data.filter(p => p.erledigt)

    const sortFn = (a, b) => {
        const dA = new Date(a.erstellt || 0)
        const dB = new Date(b.erstellt || 0)
        return sortierung === 'neu-alt' ? dB - dA : dA - dB
    }
    offene.sort(sortFn)
    erledigte.sort(sortFn)

    // Welche anzeigen
    const anzuzeigen = zeigeErledigt ? [...offene, ...erledigte] : offene

    if (anzuzeigen.length === 0) {
        liste.innerHTML = '<div class="empty">Keine Projekte gefunden.</div>'
        return
    }

    liste.innerHTML = ''

    let erledigt_trenner_gesetzt = false

    anzuzeigen.forEach(projekt => {
        if (zeigeErledigt && projekt.erledigt && !erledigt_trenner_gesetzt) {
            const trenner = document.createElement('div')
            trenner.className = 'erledigt-trenner'
            trenner.textContent = 'Erledigt'
            liste.appendChild(trenner)
            erledigt_trenner_gesetzt = true
        }

        const totalStunden = ((projekt.Zeiten || []).reduce((sum, z) => sum + (z.Stunden || 0), 0)).toFixed(2)
        const item = document.createElement('div')
        item.className = 'projekt-item' + (projekt.erledigt ? ' erledigt' : '')
        item.dataset.id = projekt.id

        item.innerHTML = `
      <div class="projekt-header">
        <span class="projekt-chevron">-</span>
        <span class="projekt-name">${escHtml(projekt.Name)}</span>
        <span class="projekt-beschreibung-small">${escHtml(projekt.Beschreibung || '')}</span>
        <span class="projekt-total">${totalStunden}h</span>
        <div class="projekt-actions">
          <button class="btn-icon" onclick="event.stopPropagation(); openZeitModal(${projekt.id})">+ Zeit</button>
          <button class="btn-icon" onclick="event.stopPropagation(); toggleErledigt(${projekt.id})" title="${projekt.erledigt ? 'Als offen markieren' : 'Als erledigt markieren'}">
            ${projekt.erledigt ? '↩' : '✓'}
          </button>
          <button class="btn-icon" onclick="event.stopPropagation(); editProjekt(${projekt.id})">✏️</button>
          <button class="btn-icon danger" onclick="event.stopPropagation(); deleteProjektConfirm(${projekt.id})">🗑</button>
        </div>
      </div>
      <div class="projekt-body">
        <div class="projekt-body-inner">
          ${renderZeitenTabelle(projekt.Zeiten || [], projekt.id)}
        </div>
      </div>
    `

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
        <td class="col-actions">
          <button class="btn-icon danger" onclick="deleteZeitConfirm(${z.id})">🗑</button>
        </td>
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

    if (!name) {
        showToast('Name ist erforderlich', 'error');
        return
    }

    if (editId) {
        const {error} = await supabase
            .from('Projekt')
            .update({Name: name, Beschreibung: beschreibung || null})
            .eq('id', editId)

        if (error) {
            showToast('Fehler: ' + error.message, 'error');
            return
        }
        showToast('Projekt aktualisiert', 'success')
    } else {
        const {error} = await supabase
            .from('Projekt')
            .insert({
                Name: name,
                Beschreibung: beschreibung || null,
                erstellt: new Date().toISOString(),
                erledigt: false,
                user_id: aktuellerUser.id
            })


        if (error) {
            showToast('Fehler: ' + error.message, 'error');
            return
        }
        showToast('Projekt erstellt', 'success')
    }

    closeProjektModal()
    ladeProjekte()
}

window.toggleErledigt = async function (id) {
    const p = projekte.find(p => p.id === id)
    if (!p) return

    const {error} = await supabase
        .from('Projekt')
        .update({erledigt: !p.erledigt})
        .eq('id', id)

    if (error) {
        showToast('Fehler: ' + error.message, 'error');
        return
    }
    showToast(p.erledigt ? 'Als offen markiert' : 'Als erledigt markiert', 'success')
    ladeProjekte()
}

window.editProjekt = function (id) {
    const p = projekte.find(p => p.id === id)
    if (p) openProjektModal(p)
}

window.deleteProjektConfirm = function (id) {
    const p = projekte.find(p => p.id === id)
    const name = p ? p.Name : 'dieses Projekt'
    document.getElementById('deleteMessage').textContent = `Projekt "${name}" wirklich löschen? Alle Zeiteinträge werden ebenfalls gelöscht.`
    deleteCallback = () => deleteProjekt(id)
    document.getElementById('modalDelete').classList.remove('hidden')
}

async function deleteProjekt(id) {
    await supabase.from('Zeiten').delete().eq('Projekt_id', id)
    await supabase.from('Projekt_Person').delete().eq('Projekt_id', id)

    const {error} = await supabase.from('Projekt').delete().eq('id', id)
    if (error) {
        showToast('Fehler: ' + error.message, 'error');
        return
    }

    showToast('Projekt gelöscht', 'success')
    ladeProjekte()
}

window.openZeitModal = function (projektId) {
    const now = new Date()
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
    document.getElementById('zeitProjektId').value = projektId
    document.getElementById('zeitStart').value = now.toISOString().slice(0, 16)
    document.getElementById('zeitStunden').value = ''
    document.getElementById('modalZeit').classList.remove('hidden')

    function setzeMaxStundenBisMitternacht() {
        const startWert = document.getElementById('zeitStart').value
        if (!startWert) return

        const start = new Date(startWert)
        const tagesEnde = new Date(start)
        tagesEnde.setHours(24, 0, 0, 0)

        const maxStunden = (tagesEnde - start) / (1000 * 60 * 60)
        document.getElementById('zeitStunden').max = maxStunden
    }

    setzeMaxStundenBisMitternacht()
}

function closeZeitModal() {
    document.getElementById('modalZeit').classList.add('hidden')
}

async function saveZeit() {
    const projektId = document.getElementById('zeitProjektId').value
    const start = document.getElementById('zeitStart').value
    const stunden = parseFloat(document.getElementById('zeitStunden').value)

    if (!projektId) {
        showToast('Kein Projekt gefunden', 'error');
        return
    }
    if (!start) {
        showToast('Bitte Datum & Startzeit angeben', 'error');
        return
    }
    if (!stunden || stunden <= 0) {
        showToast('Bitte gültige Stunden angeben', 'error');
        return
    }

    const neuerStart = new Date(start)
    const neuesEnde = new Date(neuerStart.getTime() + stunden * 60 * 60 * 1000)

    const tagesEnde = new Date(neuerStart)
    tagesEnde.setHours(24, 0, 0, 0)

    if (neuesEnde > tagesEnde) {
        const maxStunden = (tagesEnde - neuerStart) / (1000 * 60 * 60)
        const maxStundenRound = maxStunden.toFixed(2)
        showToast(`Diese Zeit würde über Mitternacht gehen. Maximal erlaubt: ${maxStundenRound}h`, 'error')
        return
    }

    const {data: alleZeiten, error: ladeError} = await supabase
        .from('Zeiten')
        .select('id, Start_Zeit, Stunden, Projekt_id')
    if (ladeError) {
        showToast('Fehler beim Prüfen: ' + ladeError.message, 'error');
        return
    }

    console.log('Alle Zeiten aus DB:', alleZeiten)
    console.log('Neuer Start:', neuerStart)
    console.log('Neues Ende:', neuesEnde)

    const ueberschneidungGleich = alleZeiten.find(z => {
        const zStart = new Date(z.Start_Zeit)
        const zEnde = new Date(zStart.getTime() + z.Stunden * 60 * 60 * 1000)
        return parseInt(z.Projekt_id) === parseInt(projektId) && neuerStart < zEnde && neuesEnde > zStart
    })

    const ueberschneidungAnders = alleZeiten.find(z => {
        const zStart = new Date(z.Start_Zeit)
        const zEnde = new Date(zStart.getTime() + z.Stunden * 60 * 60 * 1000)
        return parseInt(z.Projekt_id) !== parseInt(projektId) && neuerStart < zEnde && neuesEnde > zStart
    })

    if (ueberschneidungGleich) {
        document.getElementById('deleteMessage').textContent =
            'Zu dieser Zeit wurde bereits an diesem Projekt gearbeitet. Bitte wähle eine andere Zeit.'
        deleteCallback = null
        document.getElementById('confirmDelete').textContent = 'OK'
        document.getElementById('cancelDelete').style.display = 'none'
        document.getElementById('modalDelete').classList.remove('hidden')

        document.getElementById('confirmDelete').onclick = () => {
            closeDeleteModal()
            document.getElementById('confirmDelete').textContent = 'Löschen'
            document.getElementById('cancelDelete').style.display = ''
            document.getElementById('confirmDelete').onclick = null
            document.getElementById('confirmDelete').addEventListener('click', () => {
                if (deleteCallback) deleteCallback()
                closeDeleteModal()
            })
        }
        return

    } else if (ueberschneidungAnders) {
        const anderesProjekt = projekte.find(p => p.id === parseInt(ueberschneidungAnders.Projekt_id))
        const andersProjektName = anderesProjekt ? anderesProjekt.Name : 'einem anderen Projekt'

        const bestaetigt = await new Promise(resolve => {
            document.getElementById('deleteMessage').textContent =
                `Diese Zeit überschneidet sich mit "${andersProjektName}". Trotzdem eintragen?`
            document.getElementById('confirmDelete').textContent = 'Trotzdem eintragen'
            document.getElementById('cancelDelete').style.display = ''
            document.getElementById('modalDelete').classList.remove('hidden')

            document.getElementById('confirmDelete').onclick = () => {
                closeDeleteModal()
                document.getElementById('confirmDelete').textContent = 'Löschen'
                document.getElementById('confirmDelete').onclick = null
                document.getElementById('confirmDelete').addEventListener('click', () => {
                    if (deleteCallback) deleteCallback()
                    closeDeleteModal()
                })
                resolve(true)
            }

            document.getElementById('cancelDelete').onclick = () => {
                closeDeleteModal()
                document.getElementById('confirmDelete').textContent = 'Löschen'
                document.getElementById('confirmDelete').onclick = null
                document.getElementById('confirmDelete').addEventListener('click', () => {
                    if (deleteCallback) deleteCallback()
                    closeDeleteModal()
                })
                resolve(false)
            }
        })

        if (!bestaetigt) return
    }

    const {error} = await supabase.from('Zeiten').insert({
        Projekt_id: parseInt(projektId),
        Start_Zeit: start,
        Stunden: stunden,
        user_id: aktuellerUser.id
    })

    if (error) {
        showToast('Fehler: ' + error.message, 'error');
        return
    }

    showToast('Zeit eingetragen', 'success')
    closeZeitModal()
    ladeProjekte()
}

window.deleteZeitConfirm = function (id) {
    document.getElementById('deleteMessage').textContent = 'Diesen Zeiteintrag wirklich löschen?'
    deleteCallback = () => deleteZeit(id)
    document.getElementById('modalDelete').classList.remove('hidden')
}

async function deleteZeit(id) {
    const {error} = await supabase.from('Zeiten').delete().eq('id', id)
    if (error) {
        showToast('Fehler: ' + error.message, 'error');
        return
    }
    showToast('Eintrag gelöscht', 'success')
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
    toastTimeout = setTimeout(() => {
        toast.className = 'toast hidden'
    }, 3000)
}