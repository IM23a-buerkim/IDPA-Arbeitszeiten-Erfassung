import {supabase} from './supabaseClient.js'

const FARBEN = [
    '#7766a9', '#6B8E5A', '#8B7355', '#5A7A8B', '#8B5A7A',
    '#7A8B5A', '#5A6B8B', '#8B6B5A', '#6B5A8B', '#5A8B6B',
    '#A0522D', '#4682B4', '#8FBC8F', '#CD853F', '#708090'
]

let ansicht = 'woche'
let heute = new Date()
heute.setHours(0, 0, 0, 0)
let ankerDatum = new Date(heute)
let customVon = null
let customBis = null
let alleZeiten = []
let alleProjekte = []
let aktiveProjekte = new Set()

document.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) {
    window.location.href = 'login.html'
    return
  }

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
            document.getElementById('customBar').classList.toggle('hidden', ansicht !== 'custom')
            render()
        })
    })

    document.getElementById('btnCustomAnwenden').addEventListener('click', () => {
        const von = document.getElementById('customVon').value
        const bis = document.getElementById('customBis').value
        if (!von || !bis) {
            showToast('Bitte beide Daten wählen', 'error');
            return
        }
        customVon = new Date(von)
        customBis = new Date(bis)
        customBis.setHours(23, 59, 59, 999)
        render()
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
        case 'monat':
            d.setMonth(d.getMonth() + richtung);
            break
        case 'jahr':
            d.setFullYear(d.getFullYear() + richtung);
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
        trenner.innerHTML = `<span>Erledigt (${erledigte.length})</span><span>▶</span>`
        trenner.style.cssText = 'font-family:var(--mono);font-size:0.7rem;color:var(--text-muted);margin-top:12px;cursor:pointer;display:flex;justify-content:space-between;padding:4px 0;border-top:1px solid var(--border)'
        container.appendChild(trenner)

        const gruppe = document.createElement('div')
        gruppe.style.display = 'none'  // standardmässig eingeklappt

        erledigte.forEach((p, i) => gruppe.appendChild(erstelleFilterItem(p, offene.length + i)))
        container.appendChild(gruppe)

        trenner.addEventListener('click', () => {
            const offen = gruppe.style.display === 'none'
            gruppe.style.display = offen ? 'flex' : 'none'
            if (offen) {
                gruppe.style.flexDirection = 'column';
                gruppe.style.gap = '8px';
                gruppe.style.marginTop = '4px'
            }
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
        case 'monat':
            zeitraumZeiten = renderMonat(container);
            break
        case 'jahr':
            zeitraumZeiten = renderJahr(container);
            break
        case 'custom':
            zeitraumZeiten = renderCustom(container);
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
        case 'monat':
            label.textContent = `${monate[ankerDatum.getMonth()]} ${ankerDatum.getFullYear()}`
            break
        case 'jahr':
            label.textContent = `${ankerDatum.getFullYear()}`
            break
        case 'custom':
            label.textContent = customVon && customBis ? `${formatD(customVon)} – ${formatD(customBis)}` : 'Custom'
            break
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

function formatD(d) {
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`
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

function berechneLayoutSegmente(zeiten, von, bis) {
    const segmente = zeiten
        .map(z => {
            const start = new Date(z.Start_Zeit)
            const ende = new Date(start.getTime() + (z.Stunden || 0) * 3600000)

            if (start >= bis || ende <= von) return null

            return {
                ...z,
                segmentStart: new Date(Math.max(start.getTime(), von.getTime())),
                segmentEnde: new Date(Math.min(ende.getTime(), bis.getTime()))
            }
        })
        .filter(Boolean)
        .sort((a, b) => a.segmentStart - b.segmentStart || a.segmentEnde - b.segmentEnde)

    const layout = []
    let cluster = []
    let clusterEnde = null

    function clusterAbschliessen() {
        if (cluster.length === 0) return

        const spaltenEnden = []

        cluster.forEach(item => {
            let spalteIndex = spaltenEnden.findIndex(ende => item.segmentStart >= ende)

            if (spalteIndex === -1) {
                spalteIndex = spaltenEnden.length
                spaltenEnden.push(item.segmentEnde)
            } else {
                spaltenEnden[spalteIndex] = item.segmentEnde
            }

            item.spalteIndex = spalteIndex
        })

        const spaltenAnzahl = spaltenEnden.length || 1

        cluster.forEach(item => {
            layout.push({
                ...item,
                spaltenAnzahl
            })
        })

        cluster = []
        clusterEnde = null
    }

    segmente.forEach(item => {
        if (cluster.length === 0) {
            cluster.push(item)
            clusterEnde = item.segmentEnde
            return
        }

        if (item.segmentStart >= clusterEnde) {
            clusterAbschliessen()
            cluster.push(item)
            clusterEnde = item.segmentEnde
            return
        }

        cluster.push(item)

        if (item.segmentEnde > clusterEnde) {
            clusterEnde = item.segmentEnde
        }
    })

    clusterAbschliessen()
    return layout
}

function renderTag(container) {
    const von = new Date(ankerDatum)
    von.setHours(0, 0, 0, 0)

    const bis = new Date(ankerDatum)
    bis.setHours(23, 59, 59, 999)

    const zeiten = zeitenImBereich(von, bis)
    const layout = berechneLayoutSegmente(zeiten, von, bis)

    const grid = document.createElement('div')
    grid.className = 'tag-ansicht'

    for (let h = 0; h < 24; h++) {
        const label = document.createElement('div')
        label.className = 'stunden-label'
        label.textContent = `${String(h).padStart(2, '0')}:00`
        grid.appendChild(label)

        const zelle = document.createElement('div')
        zelle.className = 'tag-stunden-block'

        layout.forEach(z => {
            const stundeStart = z.segmentStart.getHours() + z.segmentStart.getMinutes() / 60
            const stundeEnde = z.segmentEnde.getHours() + z.segmentEnde.getMinutes() / 60

            if (stundeStart < h + 1 && stundeEnde > h) {
                const breite = 100 / z.spaltenAnzahl
                const links = z.spalteIndex * breite

                const block = document.createElement('div')
                block.className = 'tag-eintrag-block'

                const topPct = Math.max(0, (stundeStart - h)) * 100
                const heightPct = (Math.min(stundeEnde, h + 1) - Math.max(stundeStart, h)) * 100

                block.style.cssText = `
                    top:${topPct}%;
                    height:${heightPct}%;
                    left:${links}%;
                    width:${breite - 1}%;
                    background:${projektFarbe(z.Projekt_id)}
                `

                block.textContent = `${projektName(z.Projekt_id)} (${z.Stunden}h)`
                zelle.appendChild(block)
            }
        })

        grid.appendChild(zelle)
    }

    container.appendChild(grid)
    return zeiten
}

function renderWoche(container) {
    const { start, end } = wocheRange(ankerDatum)
    const zeiten = zeitenImBereich(start, end)
    const wochentage = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
    const monate = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']

    const layoutProTag = {}

    for (let t = 0; t < 7; t++) {
        const tagVon = new Date(start)
        tagVon.setDate(start.getDate() + t)
        tagVon.setHours(0, 0, 0, 0)

        const tagBis = new Date(tagVon)
        tagBis.setHours(23, 59, 59, 999)

        layoutProTag[t] = berechneLayoutSegmente(zeiten, tagVon, tagBis)
    }

    const grid = document.createElement('div')
    grid.className = 'woche-grid'

    grid.appendChild(document.createElement('div'))

    for (let t = 0; t < 7; t++) {
        const d = new Date(start)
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
            const d = new Date(start)
            d.setDate(start.getDate() + t)

            const zelle = document.createElement('div')
            zelle.className = 'woche-zelle' + (d.toDateString() === heute.toDateString() ? ' heute-col' : '')

            layoutProTag[t].forEach(z => {
                const stundeStart = z.segmentStart.getHours() + z.segmentStart.getMinutes() / 60
                const stundeEnde = z.segmentEnde.getHours() + z.segmentEnde.getMinutes() / 60

                if (stundeStart < h + 1 && stundeEnde > h) {
                    const breite = 100 / z.spaltenAnzahl
                    const links = z.spalteIndex * breite

                    const block = document.createElement('div')
                    block.className = 'woche-eintrag'

                    const topPct = Math.max(0, (stundeStart - h)) * 100
                    const heightPct = (Math.min(stundeEnde, h + 1) - Math.max(stundeStart, h)) * 100

                    block.style.cssText = `
                        top:${topPct}%;
                        height:${heightPct}%;
                        left:${links}%;
                        width:${breite - 1}%;
                        background:${projektFarbe(z.Projekt_id)}
                    `

                    block.title = `${projektName(z.Projekt_id)}: ${z.Stunden}h`
                    block.textContent = projektName(z.Projekt_id)
                    zelle.appendChild(block)
                }
            })

            grid.appendChild(zelle)
        }
    }

    container.appendChild(grid)
    return zeiten
}

function renderMonat(container) {
    const jahr = ankerDatum.getFullYear()
    const monat = ankerDatum.getMonth()
    const von = new Date(jahr, monat, 1, 0, 0, 0)
    const bis = new Date(jahr, monat + 1, 0, 23, 59, 59)
    const zeiten = zeitenImBereich(von, bis)
    const ersterTag = new Date(jahr, monat, 1)
    const letzterTag = new Date(jahr, monat + 1, 0)

    const grid = document.createElement('div')
    grid.className = 'monat-grid'

    ;['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].forEach(wt => {
        const div = document.createElement('div')
        div.className = 'monat-wochentag'
        div.textContent = wt
        grid.appendChild(div)
    })

    let startWT = ersterTag.getDay();
    if (startWT === 0) startWT = 7
    for (let i = 1; i < startWT; i++) {
        const d = new Date(ersterTag);
        d.setDate(d.getDate() - (startWT - i))
        grid.appendChild(erstelleMonatTag(d, true, zeiten))
    }
    for (let d = 1; d <= letzterTag.getDate(); d++)
        grid.appendChild(erstelleMonatTag(new Date(jahr, monat, d), false, zeiten))

    let endWT = letzterTag.getDay();
    if (endWT === 0) endWT = 7
    for (let i = endWT + 1; i <= 7; i++) {
        const d = new Date(letzterTag);
        d.setDate(d.getDate() + (i - endWT))
        grid.appendChild(erstelleMonatTag(d, true, zeiten))
    }

    container.appendChild(grid)
    return zeiten
}

function erstelleMonatTag(datum, anderMonat, zeiten) {
    const isHeute = datum.toDateString() === heute.toDateString()
    const div = document.createElement('div')
    div.className = 'monat-tag' + (isHeute ? ' heute' : '') + (anderMonat ? ' anderer-monat' : '')

    const numDiv = document.createElement('div')
    numDiv.className = 'tag-nummer'
    numDiv.textContent = datum.getDate()
    div.appendChild(numDiv)

    const eintraegeDiv = document.createElement('div')
    eintraegeDiv.className = 'tag-eintraege'
    zeiten.filter(z => new Date(z.Start_Zeit).toDateString() === datum.toDateString()).forEach(z => {
        const block = document.createElement('div')
        block.className = 'tag-eintrag'
        block.style.background = projektFarbe(z.Projekt_id)
        block.textContent = `${projektName(z.Projekt_id)} ${z.Stunden}h`
        block.title = `${projektName(z.Projekt_id)}: ${z.Stunden}h`
        eintraegeDiv.appendChild(block)
    })
    div.appendChild(eintraegeDiv)
    return div
}

function renderJahr(container) {
    const jahr = ankerDatum.getFullYear()
    const zeiten = zeitenImBereich(new Date(jahr, 0, 1), new Date(jahr, 11, 31, 23, 59, 59))
    const grid = document.createElement('div')
    grid.className = 'jahr-grid'
    const monatsNamen = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

    for (let m = 0; m < 12; m++) {
        const monatDiv = document.createElement('div')
        monatDiv.className = 'jahr-monat'
        const nameDiv = document.createElement('div')
        nameDiv.className = 'jahr-monat-name'
        nameDiv.textContent = monatsNamen[m]
        monatDiv.appendChild(nameDiv)

        const miniGrid = document.createElement('div')
        miniGrid.className = 'jahr-mini-grid'
        ;['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].forEach(wt => {
            const d = document.createElement('div');
            d.className = 'jahr-mini-wt';
            d.textContent = wt[0];
            miniGrid.appendChild(d)
        })

        const erster = new Date(jahr, m, 1);
        const letzter = new Date(jahr, m + 1, 0)
        let startWT = erster.getDay();
        if (startWT === 0) startWT = 7
        for (let i = 1; i < startWT; i++) miniGrid.appendChild(document.createElement('div'))

        let monatTotal = 0
        for (let d = 1; d <= letzter.getDate(); d++) {
            const datum = new Date(jahr, m, d)
            const tagStunden = zeiten.filter(z => new Date(z.Start_Zeit).toDateString() === datum.toDateString()).reduce((s, z) => s + (z.Stunden || 0), 0)
            monatTotal += tagStunden
            const tagDiv = document.createElement('div')
            tagDiv.className = 'jahr-mini-tag' + (tagStunden > 0 ? ' hat-eintraege' : '') + (datum.toDateString() === heute.toDateString() ? ' heute' : '')
            if (tagStunden > 0) tagDiv.style.background = FARBEN[Math.min(Math.floor(tagStunden / 2), FARBEN.length - 1)]
            tagDiv.textContent = d
            tagDiv.title = tagStunden > 0 ? `${formatD(datum)}: ${tagStunden.toFixed(1)}h` : ''
            miniGrid.appendChild(tagDiv)
        }

        monatDiv.appendChild(miniGrid)
        if (monatTotal > 0) {
            const totalDiv = document.createElement('div');
            totalDiv.className = 'jahr-monat-total';
            totalDiv.textContent = `${monatTotal.toFixed(1)}h`;
            monatDiv.appendChild(totalDiv)
        }
        grid.appendChild(monatDiv)
    }

    container.appendChild(grid)
    return zeiten
}

function renderCustom(container) {
    if (!customVon || !customBis) {
        container.innerHTML = '<div style="color:var(--text-muted);padding:40px;text-align:center;font-family:var(--mono);font-size:0.85rem">Bitte Zeitraum wählen und anwenden.</div>'
        return []
    }
    const zeiten = zeitenImBereich(customVon, customBis)
    renderTagesListe(container, customVon, customBis, zeiten)
    return zeiten
}

function renderTagesListe(container, von, bis, zeiten) {
    const wrapper = document.createElement('div')
    wrapper.style.cssText = 'display:flex;flex-direction:column;gap:8px'
    const monate = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
    const d = new Date(von);
    d.setHours(0, 0, 0, 0)
    let hatEintraege = false

    while (d <= bis) {
        const tagZeiten = zeiten.filter(z => new Date(z.Start_Zeit).toDateString() === d.toDateString())
        if (tagZeiten.length > 0) {
            hatEintraege = true
            const row = document.createElement('div')
            row.style.cssText = 'display:flex;align-items:flex-start;gap:16px;padding:10px 0;border-bottom:1px solid var(--border)'
            const datumDiv = document.createElement('div')
            datumDiv.style.cssText = 'font-family:var(--mono);font-size:0.8rem;color:var(--text-muted);min-width:100px'
            datumDiv.textContent = `${String(d.getDate()).padStart(2, '0')}. ${monate[d.getMonth()]} ${d.getFullYear()}`
            const eintraegeDiv = document.createElement('div')
            eintraegeDiv.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px'
            tagZeiten.forEach(z => {
                const block = document.createElement('div')
                block.style.cssText = `background:${projektFarbe(z.Projekt_id)};color:#0f0f0f;padding:3px 8px;border-radius:3px;font-size:0.78rem;font-weight:500`
                block.textContent = `${projektName(z.Projekt_id)} · ${z.Stunden}h`
                eintraegeDiv.appendChild(block)
            })
            row.appendChild(datumDiv);
            row.appendChild(eintraegeDiv);
            wrapper.appendChild(row)
        }
        d.setDate(d.getDate() + 1)
    }

    if (!hatEintraege) wrapper.innerHTML = '<div style="color:var(--text-muted);padding:40px;text-align:center;font-family:var(--mono);font-size:0.85rem">Keine Einträge in diesem Zeitraum.</div>'
    container.appendChild(wrapper)
}

function showToast(msg, type = 'success') {
    const toast = document.getElementById('toast')
    toast.textContent = msg
    toast.className = `toast ${type}`
    setTimeout(() => {
        toast.className = 'toast hidden'
    }, 6000)
}