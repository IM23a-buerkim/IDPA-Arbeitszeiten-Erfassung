import {supabase} from './supabaseClient.js'

const FARBEN = [
    '#9D9941', '#6B8E5A', '#8B7355', '#5A7A8B', '#8B5A7A',
    '#7A8B5A', '#5A6B8B', '#8B6B5A', '#6B5A8B', '#5A8B6B',
    '#A0522D', '#4682B4', '#8FBC8F', '#CD853F', '#708090'
]

let ansicht = 'woche'
let heute = new Date()
heute.setHours(0, 0, 0, 0)
let ankerDatum = new Date(heute)
let alleZeiten = []
let alleProjekte = []
let aktiveProjekte = new Set()

document.addEventListener('DOMContentLoaded', async () => {
    await ladeDaten()
    bindEvents()
    render()
})

async function ladeDaten() {
    const [{data: projekte, error: pe}, {data: zeiten, error: ze}] = await Promise.all([
        supabase.from('Projekt').select('id, Name, erledigt').order('Name'),
        supabase.from('Zeiten').select('id, Start_Zeit, Stunden, Projekt_id')
    ])

    if (pe || ze) {
        showToast('Fehler beim Laden', 'error');
        return
    }

    alleProjekte = projekte
    alleZeiten = zeiten
    aktiveProjekte = new Set(projekte.filter(p => !p.erledigt).map(p => p.id))

    renderFilter()
}

function bindEvents() {
    document.getElementById('btnPrev').addEventListener('click', () => {
        navigiere(-1)
        render()
    })

    document.getElementById('btnNext').addEventListener('click', () => {
        navigiere(1)
        render()
    })
    document.getElementById('btnHeute').addEventListener('click', () => {
        ankerDatum = new Date(heute)
        render()
    })

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            ansicht = btn.dataset.ansicht
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'))
            btn.classList.add('active')
            render()
        })
    })
}

function navigiere(richtung) {
    const d = new Date(ankerDatum)
    switch (ansicht) {
        case 'tag':
            d.setDate(d.getDate() + richtung);
            break
        case 'woche':
            d.setDate(d.getDate() + richtung * 7);
            break
    }
    ankerDatum = d
}

function renderFilter() {
    const container = document.getElementById('projektFilter')
    container.innerHTML = ''

    const offene = alleProjekte.filter(p => !p.erledigt)
    const erledigte = alleProjekte.filter(p => p.erledigt)

    offene.forEach((p, i) => container.appendChild(erstelleFilterItem(p, i)))

    if (erledigte.length > 0) {
        const trenner = document.createElement('div')
        trenner.className = 'filter-trenner'
        trenner.innerHTML = `<span>Erledigt (${erledigte.length})</span><span>▶</span>`
        container.appendChild(trenner)

        const gruppe = document.createElement('div')
        gruppe.style.display = 'none'
        erledigte.forEach((p, i) => gruppe.appendChild(erstelleFilterItem(p, offene.length + i)))
        container.appendChild(gruppe)

        trenner.addEventListener('click', () => {
            const offen = gruppe.style.display === 'none'
            gruppe.style.cssText = offen ? 'display:flex;flex-direction:column;gap:8px;margin-top:4px' : 'display:none'
            trenner.querySelector('span:last-child').textContent = offen ? '▼' : '▶'
        })
    }
}

function erstelleFilterItem(p, colorIdx) {
    const farbe = FARBEN[colorIdx % FARBEN.length]
    const div = document.createElement('label')
    div.className = 'filter-item'
    div.innerHTML = `
    <input type="checkbox" data-id="${p.id}" ${aktiveProjekte.has(p.id) ? 'checked' : ''} />
    <span class="filter-dot" style="background:${farbe}"></span>
    <span class="filter-name" style="${p.erledigt ? 'text-decoration:line-through;opacity:0.6' : ''}">${p.Name}</span>
  `
    div.querySelector('input').addEventListener('change', e => {
        if (e.target.checked) aktiveProjekte.add(p.id)
        else aktiveProjekte.delete(p.id)
        render()
    })
    return div
}

function renderStats(zeiten) {
    const box = document.getElementById('statsBox')
    box.innerHTML = ''

    const perProjekt = {}
    zeiten.forEach(z => {
        if (!aktiveProjekte.has(z.Projekt_id)) return
        perProjekt[z.Projekt_id] = (perProjekt[z.Projekt_id] || 0) + (z.Stunden || 0)
    })

    let total = 0
    alleProjekte.forEach((p, i) => {
        if (!aktiveProjekte.has(p.id)) return
        const h = perProjekt[p.id] || 0
        if (h === 0) return
        total += h
        const div = document.createElement('div')
        div.className = 'stat-item'
        div.innerHTML = `
      <span class="stat-name" style="color:${FARBEN[i % FARBEN.length]}">${p.Name}</span>
      <span class="stat-stunden">${h.toFixed(1)}h</span>
    `
        box.appendChild(div)
    })

    if (total > 0) {
        const totalDiv = document.createElement('div')
        totalDiv.className = 'stat-total'
        totalDiv.innerHTML = `<span>Total</span><span class="stat-stunden">${total.toFixed(1)}h</span>`
        box.appendChild(totalDiv)
    } else {
        box.innerHTML = '<div style="color:var(--text-muted);font-size:0.82rem">Keine Einträge</div>'
    }
}

function render() {
    updateLabel()
    const container = document.getElementById('kalenderContainer')
    container.innerHTML = ''
    let zeitraumZeiten = []
    switch (ansicht) {
        case 'tag':
            zeitraumZeiten = renderTag(container)
            break
        case 'woche':
            zeitraumZeiten = renderWoche(container);
            break
    }
    renderStats(zeitraumZeiten)
}

function updateLabel() {
    const label = document.getElementById('zeitraumLabel')
    const monate = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
    switch (ansicht) {
        case 'tag':
            label.textContent = `${ankerDatum.getDate()}. ${monate[ankerDatum.getMonth()]} ${ankerDatum.getFullYear()}`
            break
        case 'woche': {
            const {start, end} = wocheRange(ankerDatum)
            label.textContent = `${start.getDate()}. ${monate[start.getMonth()]} – ${end.getDate()}. ${monate[end.getMonth()]} ${end.getFullYear()}`
            break
        }
    }
}

function wocheRange(datum) {
    const d = new Date(datum)
    const tag = d.getDay()
    const montag = new Date(d)
    montag.setDate(d.getDate() - (tag === 0 ? 6 : tag - 1))
    montag.setHours(0, 0, 0, 0)
    const sonntag = new Date(montag)
    sonntag.setDate(montag.getDate() + 6)
    sonntag.setHours(23, 59, 59, 999)
    return {start: montag, end: sonntag}
}

function projektFarbe(projektId) {
    const idx = alleProjekte.findIndex(p => p.id === projektId)
    return idx >= 0 ? FARBEN[idx % FARBEN.length] : '#888'
}

function projektName(projektId) {
    const p = alleProjekte.find(p => p.id === projektId)
    return p ? p.Name : '?'
}

function zeitenImBereich(von, bis) {
    return alleZeiten.filter(z => {
        if (!aktiveProjekte.has(z.Projekt_id)) return false
        const zStart = new Date(z.Start_Zeit)
        const zEnde = new Date(zStart.getTime() + (z.Stunden || 0) * 3600000)
        return zStart < bis && zEnde > von
    })
}

function berechneSpaltenlayout(zeiten) {
    const spalten = []
    zeiten.forEach(z => {
        const zStart = new Date(z.Start_Zeit)
        const zEnde = new Date(zStart.getTime() + z.Stunden * 3600000)
        let platziert = false
        for (let s = 0; s < spalten.length; s++) {
            const letzter = spalten[s][spalten[s].length - 1]
            const lStart = new Date(letzter.Start_Zeit)
            const lEnde = new Date(lStart.getTime() + letzter.Stunden * 3600000)
            if (zStart >= lEnde) {
                spalten[s].push(z);
                platziert = true;
                break
            }
        }
        if (!platziert) spalten.push([z])
    })
    return spalten
}

function renderTag(container) {
    const von = new Date(ankerDatum);
    von.setHours(0, 0, 0, 0)
    const bis = new Date(ankerDatum);
    bis.setHours(23, 59, 59, 999)
    const zeiten = zeitenImBereich(von, bis)
    const spalten = berechneSpaltenlayout(zeiten)
    const anzahlSpalten = spalten.length || 1

    const grid = document.createElement('div')
    grid.className = 'tag-ansicht'

    for (let h = 0; h < 24; h++) {
        const label = document.createElement('div')
        label.className = 'stunden-label'
        label.textContent = `${String(h).padStart(2, '0')}:00`
        grid.appendChild(label)

        const zelle = document.createElement('div')
        zelle.className = 'tag-stunden-block'

        spalten.forEach((spalte, sIdx) => {
            const breite = 100 / anzahlSpalten
            const links = sIdx * breite

            spalte.forEach(z => {
                const zStart = new Date(z.Start_Zeit)
                const zEnde = new Date(zStart.getTime() + z.Stunden * 3600000)
                const stundeStart = zStart.getHours() + zStart.getMinutes() / 60
                const stundeEnde = zEnde.getHours() + zEnde.getMinutes() / 60

                if (stundeStart < h + 1 && stundeEnde > h) {
                    const block = document.createElement('div')
                    block.className = 'tag-eintrag-block'
                    const topPct = Math.max(0, (stundeStart - h)) * 100
                    const heightPct = (Math.min(stundeEnde, h + 1) - Math.max(stundeStart, h)) * 100
                    block.style.cssText = `top:${topPct}%;height:${heightPct}%;left:${links}%;width:${breite - 1}%;background:${projektFarbe(z.Projekt_id)}`
                    block.textContent = `${projektName(z.Projekt_id)} (${z.Stunden}h)`
                    zelle.appendChild(block)
                }
            })
        })

        grid.appendChild(zelle)
    }

    container.appendChild(grid)
    return zeiten
}

function renderWoche(container) {
    const {start, end} = wocheRange(ankerDatum)
    const zeiten = zeitenImBereich(start, end)
    const wochentage = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
    const monate = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']

    const spaltenProTag = {}
    for (let t = 0; t < 7; t++) {
        const d = new Date(start);
        d.setDate(start.getDate() + t)
        const tagZeiten = zeiten.filter(z => new Date(z.Start_Zeit).toDateString() === d.toDateString())
        spaltenProTag[t] = berechneSpaltenlayout(tagZeiten)
    }

    const grid = document.createElement('div')
    grid.className = 'woche-grid'

    grid.appendChild(document.createElement('div'))
    for (let t = 0; t < 7; t++) {
        const d = new Date(start);
        d.setDate(start.getDate() + t)
        const isHeute = d.toDateString() === heute.toDateString()
        const div = document.createElement('div')
        div.className = 'woche-tag-header' + (isHeute ? ' heute' : '')
        div.innerHTML = `<div class="wt-name">${wochentage[t]}</div><div class="wt-datum">${d.getDate()}. ${monate[d.getMonth()]}</div>`
        grid.appendChild(div)
    }

    for (let h = 0; h < 24; h++) {
        const label = document.createElement('div')
        label.className = 'stunden-label'
        label.textContent = `${String(h).padStart(2, '0')}:00`
        grid.appendChild(label)

        for (let t = 0; t < 7; t++) {
            const d = new Date(start);
            d.setDate(start.getDate() + t)
            const zelle = document.createElement('div')
            zelle.className = 'woche-zelle' + (d.toDateString() === heute.toDateString() ? ' heute-col' : '')

            const spalten = spaltenProTag[t]
            const anzahlSpalten = spalten.length || 1

            spalten.forEach((spalte, sIdx) => {
                const breite = 100 / anzahlSpalten
                const links = sIdx * breite

                spalte.forEach(z => {
                    const zStart = new Date(z.Start_Zeit)
                    const zEnde = new Date(zStart.getTime() + z.Stunden * 3600000)
                    const stundeStart = zStart.getHours() + zStart.getMinutes() / 60
                    const stundeEnde = zEnde.getHours() + zEnde.getMinutes() / 60

                    if (stundeStart < h + 1 && stundeEnde > h) {
                        const block = document.createElement('div')
                        block.className = 'woche-eintrag'
                        const topPct = Math.max(0, (stundeStart - h)) * 100
                        const heightPct = (Math.min(stundeEnde, h + 1) - Math.max(stundeStart, h)) * 100
                        block.style.cssText = `top:${topPct}%;height:${heightPct}%;left:${links}%;width:${breite - 1}%;background:${projektFarbe(z.Projekt_id)}`
                        block.title = `${projektName(z.Projekt_id)}: ${z.Stunden}h`
                        block.textContent = projektName(z.Projekt_id)
                        zelle.appendChild(block)
                    }
                })
            })

            grid.appendChild(zelle)
        }
    }

    container.appendChild(grid)
    return zeiten
}

function showToast(msg, type = 'success') {
    const toast = document.getElementById('toast')
    toast.textContent = msg
    toast.className = `toast ${type}`
    setTimeout(() => {
        toast.className = 'toast hidden'
    }, 3000)
}