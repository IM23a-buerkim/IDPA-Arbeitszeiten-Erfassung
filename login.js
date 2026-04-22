import { supabase } from './supabaseClient.js'

document.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await supabase.auth.getSession()
  if (session) { window.location.href = 'index.html'; return }

  document.getElementById('btnLogin').addEventListener('click', login)
  document.getElementById('btnRegister').addEventListener('click', register)

  document.getElementById('loginPasswort').addEventListener('keydown', e => {
    if (e.key === 'Enter') login()
  })

  document.getElementById('btnPasswortReset').addEventListener('click', e => {
    e.preventDefault()
    document.getElementById('loginForm').style.display = 'none'
    document.getElementById('resetForm').style.display = 'block'
  })

  document.getElementById('btnResetZurueck').addEventListener('click', () => {
    document.getElementById('resetForm').style.display = 'none'
    document.getElementById('loginForm').style.display = 'block'
  })

  document.getElementById('btnResetSenden').addEventListener('click', passwortReset)
})

async function login() {
  const email = document.getElementById('loginEmail').value.trim()
  const passwort = document.getElementById('loginPasswort').value
  const fehler = document.getElementById('loginError')

  fehler.className = 'form-msg'

  if (!email || !passwort) {
    fehler.textContent = 'Bitte E-Mail und Passwort eingeben.'
    fehler.className = 'form-msg error'
    return
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password: passwort })

  if (error) {
    fehler.textContent = 'Falsche E-Mail oder Passwort.'
    fehler.className = 'form-msg error'
    return
  }

  window.location.href = 'index.html'
}

async function register() {
  const email = document.getElementById('loginEmail').value.trim()
  const passwort = document.getElementById('loginPasswort').value
  const fehler = document.getElementById('loginError')

  fehler.className = 'form-msg'

  if (!email || !passwort) {
    fehler.textContent = 'Bitte E-Mail und Passwort eingeben.'
    fehler.className = 'form-msg error'
    return
  }

  if (passwort.length < 6) {
    fehler.textContent = 'Passwort muss mindestens 6 Zeichen haben.'
    fehler.className = 'form-msg error'
    return
  }

  const { error } = await supabase.auth.signUp({ email, password: passwort })

  if (error) {
    fehler.textContent = error.message
    fehler.className = 'form-msg error'
    return
  }

  fehler.textContent = 'Bestätigungs-E-Mail gesendet! Bitte E-Mail prüfen.'
  fehler.className = 'form-msg success'
}

async function passwortReset() {
  const email = document.getElementById('resetEmail').value.trim()
  const msg = document.getElementById('resetMsg')

  msg.className = 'form-msg'

  if (!email) {
    msg.textContent = 'Bitte E-Mail eingeben.'
    msg.className = 'form-msg error'
    return
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + '/index.html'
  })

  if (error) {
    msg.textContent = error.message
    msg.className = 'form-msg error'
  } else {
    msg.textContent = 'Reset-Link wurde gesendet!'
    msg.className = 'form-msg success'
  }
}