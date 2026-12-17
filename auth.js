// Geoportal Sanear Amazônia — Tela de acesso
// A senha não fica escrita no código: comparamos apenas o hash SHA-256 de "USUARIO:senha".
// Os dados (data/*.js) e a aplicação (app.js) só são carregados depois do login.
//
// Para trocar usuário/senha: gere o SHA-256 de "USUARIO:senha" (usuário em MAIÚSCULAS)
// e substitua o hash correspondente em ACCOUNTS abaixo.
//
// Perfis:
//   - "ieb"    → visão institucional (sem as pendências de coleta GPS)
//   - "equipe" → informações completas
(function () {
    'use strict';

    const ACCOUNTS = {
        '2c0f009505c4bd2592fbc272dd9ce2ce616db8c0cb5182163f4256cf99807749': 'ieb',    // IEB
        '1e3ceefbe48d47842c2fdbfb1c4658fb06ccbed17ec2467173d8fbf5f3981b18': 'equipe'  // Equipe
    };
    const SESSION_KEY = 'sanear_geoportal_auth';
    const MAX_ATTEMPTS = 5;
    const LOCK_SECONDS = 30;

    const SCRIPTS = [
        'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
        'https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js',
        'data/pontos_familias_sig_atualizadas.js',
        'data/pontos_comunidades_regiao_1.js',
        'data/paraiso.js',
        'data/rios_principais.js',
        'data/resex_verde_para_sempre.js',
        'data/porto_de_moz.js',
        'data/brasil.js',
        'app.js'
    ];

    // ---------- SHA-256 (WebCrypto quando disponível; JS puro como alternativa, p/ abrir via file://) ----------
    function sha256Fallback(str) {
        const ascii = unescape(encodeURIComponent(str));
        const rr = (v, a) => (v >>> a) | (v << (32 - a));
        const maxWord = Math.pow(2, 32);
        const words = [];
        const bitLen = ascii.length * 8;
        let hash = [], k = [], primes = 0;
        const composite = {};
        for (let c = 2; primes < 64; c++) {
            if (!composite[c]) {
                for (let i = 0; i < 313; i += c) composite[i] = c;
                hash[primes] = (Math.pow(c, 0.5) * maxWord) | 0;
                k[primes++] = (Math.pow(c, 1 / 3) * maxWord) | 0;
            }
        }
        let msg = ascii + '\x80';
        while (msg.length % 64 - 56) msg += '\x00';
        for (let i = 0; i < msg.length; i++) {
            words[i >> 2] |= msg.charCodeAt(i) << ((3 - i) % 4) * 8;
        }
        words[words.length] = (bitLen / maxWord) | 0;
        words[words.length] = bitLen;
        for (let j = 0; j < words.length;) {
            const w = words.slice(j, j += 16);
            const old = hash;
            hash = hash.slice(0, 8);
            for (let i = 0; i < 64; i++) {
                const w15 = w[i - 15], w2 = w[i - 2];
                const a = hash[0], e = hash[4];
                const t1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ (~e & hash[6])) + k[i]
                    + (w[i] = i < 16 ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
                const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
                hash = [(t1 + t2) | 0].concat(hash);
                hash[4] = (hash[4] + t1) | 0;
            }
            for (let i = 0; i < 8; i++) hash[i] = (hash[i] + old[i]) | 0;
        }
        let out = '';
        for (let i = 0; i < 8; i++) for (let j = 3; j + 1; j--) {
            const b = (hash[i] >> (j * 8)) & 255;
            out += (b < 16 ? '0' : '') + b.toString(16);
        }
        return out;
    }

    async function sha256(str) {
        try {
            if (window.crypto && crypto.subtle) {
                const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
                return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
            }
        } catch (e) { /* cai no fallback */ }
        return sha256Fallback(str);
    }
    window.__sha256Fallback = sha256Fallback; // usado apenas para diagnóstico

    // ---------- Carregamento sequencial da aplicação ----------
    // Na versão "arquivo único" (apresentação), os scripts locais vêm embutidos na página
    // como <script type="text/x-deferred" data-src="...">; aqui eles viram Blob URLs.
    function resolveSrc(src) {
        const inline = document.querySelector(`script[type="text/x-deferred"][data-src="${src}"]`);
        if (!inline) return src;
        return URL.createObjectURL(new Blob([inline.textContent], { type: 'text/javascript' }));
    }

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = resolveSrc(src);
            s.async = false;
            s.onload = resolve;
            s.onerror = () => reject(new Error('Falha ao carregar ' + src));
            document.body.appendChild(s);
        });
    }

    let appLoaded = false;
    async function unlockApp(role) {
        // O perfil precisa estar definido ANTES de app.js ser carregado
        window.GEOPORTAL_ROLE = role;
        document.body.dataset.role = role;
        document.body.classList.remove('is-locked');
        const screen = document.getElementById('auth-screen');
        if (screen) {
            screen.classList.add('is-leaving');
            setTimeout(() => screen.remove(), 350);
        }
        if (appLoaded) return;
        appLoaded = true;
        for (const src of SCRIPTS) await loadScript(src);
    }

    function logout() {
        try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
        location.reload();
    }

    // ---------- Interface ----------
    document.addEventListener('DOMContentLoaded', () => {
        const btnLogout = document.getElementById('btn-logout');
        if (btnLogout) btnLogout.addEventListener('click', logout);

        let stored = null;
        try { stored = sessionStorage.getItem(SESSION_KEY); } catch (e) { /* ignore */ }
        if (stored && Object.prototype.hasOwnProperty.call(ACCOUNTS, stored)) { unlockApp(ACCOUNTS[stored]); return; }

        const form = document.getElementById('auth-form');
        const userEl = document.getElementById('auth-user');
        const passEl = document.getElementById('auth-pass');
        const errEl = document.getElementById('auth-error');
        const submitEl = document.getElementById('auth-submit');
        const toggleEl = document.getElementById('auth-toggle-pass');
        let attempts = 0;

        if (userEl) userEl.focus();

        if (toggleEl && passEl) {
            toggleEl.addEventListener('click', () => {
                const show = passEl.type === 'password';
                passEl.type = show ? 'text' : 'password';
                toggleEl.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
                toggleEl.innerHTML = show ? '<i class="fa-solid fa-eye-slash" aria-hidden="true"></i>' : '<i class="fa-solid fa-eye" aria-hidden="true"></i>';
            });
        }

        function showError(msg) {
            errEl.textContent = msg;
            errEl.hidden = false;
            form.classList.remove('shake');
            void form.offsetWidth;
            form.classList.add('shake');
        }

        form.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            errEl.hidden = true;
            const user = (userEl.value || '').trim().toUpperCase();
            const pass = passEl.value || '';
            if (!user || !pass) { showError('Informe o usuário e a senha.'); return; }

            submitEl.disabled = true;
            submitEl.classList.add('is-loading');
            const hash = await sha256(user + ':' + pass);

            if (Object.prototype.hasOwnProperty.call(ACCOUNTS, hash)) {
                try { sessionStorage.setItem(SESSION_KEY, hash); } catch (e) { /* ignore */ }
                submitEl.querySelector('span').textContent = 'Acesso liberado';
                unlockApp(ACCOUNTS[hash]).catch(err => {
                    console.error(err);
                    alert('Não foi possível carregar o geoportal. Verifique a conexão com a internet e recarregue a página.');
                });
                return;
            }

            attempts++;
            passEl.value = '';
            passEl.focus();
            submitEl.classList.remove('is-loading');
            if (attempts >= MAX_ATTEMPTS) {
                let left = LOCK_SECONDS;
                showError(`Muitas tentativas. Aguarde ${left}s para tentar novamente.`);
                const t = setInterval(() => {
                    left--;
                    if (left <= 0) {
                        clearInterval(t);
                        attempts = 0;
                        submitEl.disabled = false;
                        errEl.hidden = true;
                    } else {
                        errEl.textContent = `Muitas tentativas. Aguarde ${left}s para tentar novamente.`;
                    }
                }, 1000);
            } else {
                submitEl.disabled = false;
                showError('Usuário ou senha incorretos.');
            }
        });
    });
})();
