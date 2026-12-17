// Geoportal Sanear Amazônia — Região 1 (Porto de Moz / Resex Verde para Sempre)
// IEB - Instituto Internacional de Educação do Brasil • Memorial Chico Mendes • MDS
// Arquitetura Multi-Visão: Dashboard Geral + Mapa Interativo focado em Sanear (TS's) ou SAFISP

// Inicia imediatamente se o DOM já estiver pronto (app.js é carregado após o login, via auth.js)
(function startWhenReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
})(() => {
    // =========================================================================
    // Perfil de acesso (definido por auth.js). "equipe" vê tudo; os demais (ex.: "ieb") não veem pendências de GPS.
    const FULL_ACCESS = window.GEOPORTAL_ROLE === 'equipe';

    // Acesso IEB: valores informados pela coordenação por comunidade (gapa e pp são aplicados nas famílias;
    // obras entra só no quadro "Andamento por comunidade")
    const IEB_COMMUNITY_OVERRIDES = {
        "Por ti meu Deus": { obras: 10, pp: 49, gapa: 49 },
        "Nossa Senhora do Perpétuo Socorro do Rio Arimum": { gapa: 16, pp: 16 }
    };

    // Acesso IEB: obras de TS informadas pela equipe e ainda não lançadas no banco de dados.
    // O acesso Equipe mostra só o que está no banco.
    //  - Obras concluídas (por beneficiário; a família já conta entre as obras da comunidade)
    const IEB_TS_CONCLUIDAS_BENEF = ["ELENILTON DUARTE GOMES"];
    //  - Obras iniciadas a mais (Por ti meu Deus), somadas aos totais quando não há filtro
    const IEB_TS_INICIADAS_EXTRA = 10;
    const IEB_TS_INICIADAS_COMUNIDADE = "Por ti meu Deus";

    // Acesso IEB: comunidades retiradas de todo o geoportal (o acesso Equipe vê todas)
    const IEB_COMUNIDADES_OCULTAS = ["Jipuru", "Vila Paraíso"];

    // 1. UTILITIES & TOASTS
    // =========================================================================

    function cleanText(text) {
        if (text === null || text === undefined) return "";
        return text.toString()
            .replace(/Vila Para\ufffdso/g, 'Vila Paraíso')
            .replace(/Para\ufffdso/g, 'Paraíso')
            .replace(/S\ufffdo Sebasti\ufffdo do Ju\ufffdara/g, 'São Sebastião do Juçara')
            .replace(/Ju\ufffdara/g, 'Juçara')
            .replace(/Perp\ufffdtuo/g, 'Perpétuo')
            .replace(/Aut\ufffdnomo/g, 'Autônomo')
            .replace(/V\ufffdrzea/g, 'Várzea')
            .replace(/N\ufffdo/g, 'Não')
            .replace(/cria\ufffd\ufffdo/g, 'criação')
            .replace(/Cria\ufffd\ufffdo/g, 'Criação')
            .replace(/diagn\ufffdstico/g, 'diagnóstico')
            .replace(/ro\ufffdado/g, 'roçado')
            .replace(/ro\ufffda/g, 'roça')
            .replace(/a\ufffda\ufffd/g, 'açaí')
            .replace(/hortali\ufffdas/g, 'hortaliças')
            .replace(/irriga\ufffd\ufffdo/g, 'irrigação')
            .replace(/produ\ufffd\ufffdo/g, 'produção')
            .replace(/Jos\ufffd/g, 'José')
            .replace(/\ufffd/g, '')
            .trim();
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    const setEl = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    const setWidth = (id, pct) => { const el = document.getElementById(id); if (el) el.style.width = `${pct}%`; };

    const toastContainer = document.getElementById('toast-container');
    function showToast(message, type = 'info', duration = 3600) {
        if (!toastContainer) return;
        const colors = {
            info: 'bg-slate-900/95 border-slate-700 text-white',
            success: 'bg-emerald-900/95 border-emerald-600 text-white',
            warning: 'bg-amber-900/95 border-amber-500 text-amber-50'
        };
        const icons = {
            info: 'fa-circle-info text-teal-300',
            success: 'fa-circle-check text-emerald-400',
            warning: 'fa-triangle-exclamation text-amber-300'
        };
        const el = document.createElement('div');
        el.className = `toast-msg px-4 py-2.5 rounded-xl border shadow-2xl text-xs font-semibold flex items-center gap-2.5 backdrop-blur-md ${colors[type] || colors.info}`;
        el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${escapeHtml(message)}</span>`;
        toastContainer.appendChild(el);
        setTimeout(() => {
            el.style.opacity = '0';
            el.style.transform = 'translateY(8px)';
            el.style.transition = 'all 0.25s ease';
            setTimeout(() => el.remove(), 260);
        }, duration);
    }

    // =========================================================================
    // 2. DATA EXTRACTION & NORMALIZATION
    // =========================================================================

    const COMMUNITY_COLORS = {
        "Por ti meu Deus": { fill: '#10b981', border: '#065f46' },
        "São Sebastião do Juçara": { fill: '#0ea5e9', border: '#0369a1' },
        "Jipuru": { fill: '#f59e0b', border: '#b45309' },
        "Nossa Senhora do Perpétuo Socorro do Rio Arimum": { fill: '#a855f7', border: '#6b21a8' },
        "Vila Paraíso": { fill: '#f43f5e', border: '#be123c' }
    };

    const COMMUNITY_SHORT = {
        "Por ti meu Deus": "Por ti meu Deus",
        "São Sebastião do Juçara": "São Sebastião do Juçara",
        "Jipuru": "Jipuru",
        "Nossa Senhora do Perpétuo Socorro do Rio Arimum": "N. Sra. Perpétuo Socorro (Arimum)",
        "Vila Paraíso": "Vila Paraíso"
    };

    function normalizeCommunityName(rawName) {
        if (!rawName) return "Por ti meu Deus";
        const s = rawName.toString().toLowerCase().trim();
        if (s.includes("por ti") || s.includes("pmd") || s.includes("deus")) return "Por ti meu Deus";
        if (s.includes("juçara") || s.includes("jucara") || s.includes("sebastião") || s.includes("sebastiao")) return "São Sebastião do Juçara";
        if (s.includes("jipuru")) return "Jipuru";
        if (s.includes("arimum") || s.includes("perpétuo") || s.includes("perpetuo")) return "Nossa Senhora do Perpétuo Socorro do Rio Arimum";
        if (s.includes("paraíso") || s.includes("paraiso") || s.includes("paraí")) return "Vila Paraíso";
        return cleanText(rawName);
    }

    // Communities from GeoJSONs
    const COMMUNITIES = [];
    const seenCommNames = new Set();
    const rawCommFeatures = []
        .concat((typeof data_pontos_comunidades_regiao_1 !== 'undefined' && data_pontos_comunidades_regiao_1.features) ? data_pontos_comunidades_regiao_1.features : [])
        .concat((typeof data_paraiso !== 'undefined' && data_paraiso.features) ? data_paraiso.features : []);

    rawCommFeatures.forEach(feat => {
        if (!feat.geometry || !feat.geometry.coordinates) return;
        const [lng, lat] = feat.geometry.coordinates;
        const canonicalName = normalizeCommunityName((feat.properties && feat.properties.Name) || "Comunidade");
        if (!seenCommNames.has(canonicalName)) {
            seenCommNames.add(canonicalName);
            COMMUNITIES.push({
                name: canonicalName,
                shortName: COMMUNITY_SHORT[canonicalName] || canonicalName,
                lat,
                lng,
                color: (COMMUNITY_COLORS[canonicalName] && COMMUNITY_COLORS[canonicalName].fill) || '#0284c7'
            });
        }
    });

    if (COMMUNITIES.length === 0) {
        COMMUNITIES.push(
            { name: "Por ti meu Deus", shortName: "Por ti meu Deus", lat: -2.061674, lng: -52.302581, color: '#10b981' },
            { name: "São Sebastião do Juçara", shortName: "São Sebastião do Juçara", lat: -1.887998, lng: -52.432893, color: '#0ea5e9' },
            { name: "Jipuru", shortName: "Jipuru", lat: -2.139168, lng: -52.405073, color: '#f59e0b' },
            { name: "Nossa Senhora do Perpétuo Socorro do Rio Arimum", shortName: "N. Sra. Perpétuo Socorro (Arimum)", lat: -2.061674, lng: -52.366736, color: '#a855f7' },
            { name: "Vila Paraíso", shortName: "Vila Paraíso", lat: -2.125279, lng: -52.433401, color: '#f43f5e' }
        );
    }

    // Extract families
    const families = [];
    const sourceDataset = (typeof data_pontos_familias_sig_atualizadas !== 'undefined') ? data_pontos_familias_sig_atualizadas : null;
    // CPF só aparece no acesso Equipe e quando os dados carregados o trazem (a versão publicada online não traz)
    const SHOW_CPF = FULL_ACCESS && !!(sourceDataset && sourceDataset.features && sourceDataset.features.some(ft => ft.properties && ft.properties.CPF));
    document.body.dataset.cpf = SHOW_CPF ? '1' : '0';

    // ---------------------------------------------------------------------
    // Perfil das famílias (painel "Visão Geral")
    // Sexo do beneficiário: ESTIMADO pelo primeiro nome (o banco não tem campo de sexo).
    // Se o banco passar a ter uma coluna SEXO (F/M), ela é usada no lugar da estimativa.
    // ---------------------------------------------------------------------
    const NOMES_MASCULINOS = new Set(['ADRIANO', 'ADRIVANO', 'AGNOR', 'ARIELSON', 'BENEDITO', 'BERLISON', 'CLAUDINEI',
        'CLEIDSON', 'EDILENO', 'ELENILTON', 'ELILSON', 'EMANOEL', 'ESMAEL', 'GEANDERSON', 'HONORIO', 'JANILSON', 'JOAO',
        'JOSINALDO', 'JOSE', 'LEANDRO', 'LUIZ', 'LUZENILDO', 'MAGINO', 'MANOEL', 'MAXCIEL', 'MOISES', 'MOZARTE', 'OSVALDO',
        'RAIMUNDO', 'REGIVALDO', 'SEBASTIAO', 'SIMAS', 'THIAGO', 'WALMIR', 'WENDREL', 'WAGNO', 'ANTONIO', 'FRANCISCO',
        'PEDRO', 'PAULO', 'CARLOS', 'MARCOS', 'JORGE', 'MIGUEL', 'LUCAS', 'RAFAEL', 'GABRIEL', 'DANIEL', 'EDSON', 'NILSON']);
    const NOMES_FEMININOS = new Set(['ADAILDES', 'DALIVANI', 'LUZENIR', 'SALIMAR', 'WARLECI', 'KELY', 'SUELY', 'ROSELI',
        'JAMILY', 'DIENIFER', 'ANDRIELI', 'GEICELINI', 'NAELE', 'RUTE', 'ESTER', 'RAQUEL', 'ISABEL', 'BEATRIZ', 'IRIS']);
    const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    function estimarSexo(nome, sexoInformado) {
        const inf = semAcento(cleanText(sexoInformado || ''));
        if (inf.startsWith('F')) return { sexo: 'F', estimado: false };
        if (inf.startsWith('M')) return { sexo: 'M', estimado: false };
        const primeiro = semAcento(cleanText(nome).split(/\s+/)[0] || '');
        if (NOMES_MASCULINOS.has(primeiro)) return { sexo: 'M', estimado: true };
        if (NOMES_FEMININOS.has(primeiro)) return { sexo: 'F', estimado: true };
        // Regra geral do português: terminação em A/E/I/Y tende a feminino; demais, masculino
        return { sexo: /[AEIY]$/.test(primeiro) ? 'F' : 'M', estimado: true };
    }
    function faixaEtaria(props) {
        if (props.FAIXA_ETARIA) return props.FAIXA_ETARIA;
        const m = String(props.NASCIMENTO || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (!m) return 'Não informado';
        const hoje = new Date(), d = +m[1], mes = +m[2], a = +m[3];
        let idade = hoje.getFullYear() - a;
        if (hoje.getMonth() + 1 < mes || (hoje.getMonth() + 1 === mes && hoje.getDate() < d)) idade--;
        return idade >= 60 ? 'Idoso' : idade >= 18 ? 'Adulto' : 'Jovem';
    }

    const parseCapStatus = (raw) => {
        const v = cleanText(raw);
        if (!v) return { status: "Pendente", label: "Pendente" };
        const vl = v.toLowerCase();
        if (vl.startsWith("n") || vl.includes("pendente")) return { status: "Pendente", label: "Pendente" };
        return { status: "Realizada", label: vl === "sim" ? "Sim" : v };
    };

    if (sourceDataset && sourceDataset.features) {
        sourceDataset.features.forEach((feature, i) => {
            const props = feature.properties || {};
            const geom = feature.geometry;
            const coords = (geom && geom.coordinates && geom.coordinates.length >= 2) ? geom.coordinates : null;
            const hasCoords = !!coords && !isNaN(coords[0]) && !isNaN(coords[1]) && (coords[0] !== 0 || coords[1] !== 0);
            const lng = hasCoords ? Number(coords[0]) : null;
            const lat = hasCoords ? Number(coords[1]) : null;

            const beneficiary = cleanText(props.BENEFICIARIO || props.BENEFICIAR || `Família ${i + 1}`);
            // Acesso IEB: dados pessoais sensíveis (CPF, NIS, telefone, nascimento) não são carregados
            const cpf = SHOW_CPF ? (cleanText(props.CPF) || "Não informado") : "";
            const nascimento = FULL_ACCESS ? (cleanText(props.NASCIMENTO) || "Não informado") : "";
            const telefone = FULL_ACCESS ? (cleanText(props.TELEFONE) || "") : "";
            const cadastro = cleanText(props.CADASTRO) || "Não informado";
            const community = normalizeCommunityName(props.COMUNIDADE);
            const modelo = cleanText(props.MODELO_INDICADO || props.MODELO_IND) || "24 - Sist. Multiuso Autônomo com SAFISP";
            const modeloCodigo = modelo.startsWith("26") ? "26" : "24";
            const situacao = cleanText(props.SITUACAO) || "Adicionado(a)";

            // Fomento SAFISP
            const rawFomento = cleanText(props.FOMENTO);
            const fl = rawFomento.toLowerCase();
            let fomento = "Pendente";
            if (fl === "sim") fomento = "Sim";
            else if (fl.includes("aposentad")) fomento = "Aposentado(a)";
            else if (fl.startsWith("n")) fomento = "Não";

            // Capacitações
            const rawCapAgua = props["CAPACITACAO AGUA E SAUDE AMBIENTAL"] ?? props["CAPACITAÇÃO AGUA E SAUDE AMBIENTAL"] ?? props.CAPACITACAO_AGUA;
            const rawCapGapa = props["CAPACITACAO GAPA"] ?? props["CAPACITAÇÃO GAPA"] ?? props.CAPACITACAO_GAPA;
            const capAguaObj = parseCapStatus(rawCapAgua);
            const capGapaObj = parseCapStatus(rawCapGapa);

            // Construção de TS's
            const rawConstrucao = cleanText(props.CONSTRUCAO ?? props["CONSTRUÇÃO"] ?? props.TECNOLOGIA_ASSOCIADA);
            const cl = rawConstrucao.toLowerCase();
            let statusConstrucao = "Não iniciada";
            if (cl === "sim" || cl.includes("conclu") || cl.includes("finaliz") || cl.includes("entregue")) {
                statusConstrucao = "Concluída";
            } else if (cl.includes("iniciada") || cl.includes("andamento") || cl.includes("obra") || cl.includes("execu")) {
                statusConstrucao = "Em andamento";
            }

            if (!FULL_ACCESS && IEB_TS_CONCLUIDAS_BENEF.includes(beneficiary.toUpperCase())) statusConstrucao = "Concluída";

            // Diagnóstico Familiar SAFISP (Etapa 4 — 1ª Visita Individual)
            const rawDiagSafisp = cleanText(props.DIAGNOSTICO_SAFISP ?? props["DISGNOSTICO SAFISP"]);
            const diagSafisp = rawDiagSafisp.toLowerCase() === "sim" ? "Realizado" : "Aguardando";

            // Projeto Produtivo (Etapa 5 — 2ª Visita Individual)
            const rawPP = cleanText(props.PROJETO_PRODUTIVO ?? props["Projeto Produtivo"]);
            const ppl = rawPP.toLowerCase();
            let projetoProdStatus = "aguardando"; // 'realizado' | 'verificacao' | 'aguardando'
            let projetoProdLabel = "Aguardando";
            if (ppl === "sim" || ppl === "ok") {
                projetoProdStatus = "realizado";
                projetoProdLabel = "Sim";
            } else if (ppl.length > 0) {
                projetoProdStatus = "verificacao";
                projetoProdLabel = rawPP;
            }

            const diagnosticDesc = cleanText(props.DIAGNOSTICO || props.DIAGNOSTIC);
            const pessoasNa = Number(props.PESSOAS_NA_FAMILIA ?? props.PESSOAS_NA ?? 0);
            const rendaPor = Number(props.RENDA_POR_PESSOA ?? props.RENDA_POR_ ?? 0);
            const sexoInfo = estimarSexo(beneficiary, props.SEXO);
            const faixa = faixaEtaria(props);

            families.push({
                id: 'fam_' + (i + 1),
                index: i + 1,
                beneficiary,
                cpf,
                birth: nascimento,
                phone: telefone,
                cadastroDate: cadastro,
                community,
                modelo,
                modeloCodigo,
                situacao,
                fomento,
                fomentoRaw: rawFomento || "Pendente",
                capAgua: capAguaObj.status,
                capAguaLabel: capAguaObj.label,
                capGapa: capGapaObj.status,
                capGapaLabel: capGapaObj.label,
                statusConstrucao,
                diagSafisp,
                projetoProdStatus,
                projetoProdLabel,
                diagnosticDesc,
                pessoasNa,
                rendaPor,
                sexo: sexoInfo.sexo,
                sexoEstimado: sexoInfo.estimado,
                faixaEtaria: faixa,
                hasCoords,
                lat,
                lng,
                coordinatesText: hasCoords ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : (window.GEOPORTAL_ROLE === 'equipe' ? "Pendente GPS" : "—")
            });
        });
    }

    // Acesso IEB: comunidades que não aparecem (somem do mapa, filtros, tabelas e contagens)
    if (!FULL_ACCESS) {
        const hidden = new Set(IEB_COMUNIDADES_OCULTAS);
        for (let i = families.length - 1; i >= 0; i--) if (hidden.has(families[i].community)) families.splice(i, 1);
        for (let i = COMMUNITIES.length - 1; i >= 0; i--) if (hidden.has(COMMUNITIES[i].name)) COMMUNITIES.splice(i, 1);

        // GAPA e Projeto Produtivo informados pela coordenação: marcados nas famílias da comunidade,
        // para valer no painel geral, no mapa SAFISP, nos filtros e na tabela
        Object.entries(IEB_COMMUNITY_OVERRIDES).forEach(([comm, ovr]) => {
            const list = families.filter(f => f.community === comm);
            const markUntil = (target, isDone, setDone) => {
                if (target == null) return;
                let done = list.filter(isDone).length;
                for (const f of list) { if (done >= target) break; if (!isDone(f)) { setDone(f); done++; } }
            };
            markUntil(ovr.gapa, f => f.capGapa === 'Realizada', f => { f.capGapa = 'Realizada'; f.capGapaLabel = 'Sim'; });
            markUntil(ovr.pp, f => f.projetoProdStatus === 'realizado', f => { f.projetoProdStatus = 'realizado'; f.projetoProdLabel = 'Sim'; });
        });
    }

    COMMUNITIES.sort((a, b) => families.filter(f => f.community === b.name).length - families.filter(f => f.community === a.name).length);
    document.querySelectorAll('.js-comm-count').forEach(el => { el.textContent = COMMUNITIES.length; });
    if (!SHOW_CPF) {
        const si = document.getElementById('search-input'); if (si) si.placeholder = 'Nome ou comunidade…';
        const ts = document.getElementById('table-search'); if (ts) ts.placeholder = 'Filtrar nome, comunidade…';
    }
    if (!FULL_ACCESS) IEB_COMUNIDADES_OCULTAS.forEach(name => { const o = document.querySelector(`#filter-comunidade option[value="${name}"]`); if (o) o.remove(); });

    const totalFamiliesCount = families.length;
    const mappedFamiliesCount = families.filter(f => f.hasCoords).length;
    const pendingGpsCount = totalFamiliesCount - mappedFamiliesCount;

    setEl('header-total-badge', FULL_ACCESS ? `${totalFamiliesCount} famílias (${mappedFamiliesCount} GPS)` : `${totalFamiliesCount} famílias`);
    setEl('total-count-label', totalFamiliesCount);

    // =========================================================================
    // 3. OVERVIEW DASHBOARD POPULATION
    // =========================================================================

    function populateOverviewDashboard() {
        const META = 344;
        const metaPct = Math.min(Math.round((totalFamiliesCount / META) * 100), 100);
        setEl('dash-meta-cad', totalFamiliesCount);
        setEl('dash-meta-pct', `${metaPct}% atingido`);
        setEl('dash-meta-gps', `${mappedFamiliesCount} no mapa (GPS)`);
        setEl('dash-meta-pend-gps', `${pendingGpsCount} aguardando GPS`);
        setEl('dash-meta-remaining', `Restam ${Math.max(0, META - totalFamiliesCount)} p/ meta`);
        setWidth('dash-meta-bar', metaPct);

        // Frente 1: Sanear (TS's)
        const f1Obras = families.filter(f => f.statusConstrucao !== 'Não iniciada').length;
        const f1Agua = families.filter(f => f.capAgua === 'Realizada').length;
        const f1AguaPct = totalFamiliesCount ? Math.round((f1Agua / totalFamiliesCount) * 100) : 0;
        const f1Mod24 = families.filter(f => f.modeloCodigo === '24').length;
        const f1Mod26 = families.filter(f => f.modeloCodigo === '26').length;

        setEl('dash-f1-total', totalFamiliesCount);
        setEl('dash-f1-gps', `(${mappedFamiliesCount} GPS)`);
        if (FULL_ACCESS) {
            setEl('dash-f1-obras', f1Obras);
        } else {
            // Acesso IEB: mesmos números do quadro "Construção de TS's"
            const obrasEl = document.getElementById('dash-f1-obras');
            const concluidas = families.filter(f => f.statusConstrucao === 'Concluída').length;
            if (obrasEl) {
                obrasEl.textContent = f1Obras + IEB_TS_INICIADAS_EXTRA;
                const meta = obrasEl.nextElementSibling;
                if (meta && concluidas > 0) meta.textContent = `obras · ${concluidas} concluída${concluidas > 1 ? 's' : ''}`;
            }
        }
        setEl('dash-f1-agua', f1Agua);
        setEl('dash-f1-agua-pct', `${f1AguaPct}%`);
        setEl('dash-f1-mod24', f1Mod24);
        setEl('dash-f1-mod26', f1Mod26);

        // Frente 2: SAFISP
        const f2Sim = families.filter(f => f.fomento === 'Sim').length;
        const f2Apos = families.filter(f => f.fomento === 'Aposentado(a)').length;
        const f2Nao = totalFamiliesCount - f2Sim - f2Apos;
        const f2Gapa = families.filter(f => f.capGapa === 'Realizada').length;
        const f2GapaPct = totalFamiliesCount ? Math.round((f2Gapa / totalFamiliesCount) * 100) : 0;
        const f2Diag = families.filter(f => f.diagSafisp === 'Realizado').length;
        const f2DiagPct = totalFamiliesCount ? Math.round((f2Diag / totalFamiliesCount) * 100) : 0;
        const f2PP = families.filter(f => f.projetoProdStatus === 'realizado').length;
        const f2PPPct = totalFamiliesCount ? Math.round((f2PP / totalFamiliesCount) * 100) : 0;

        setEl('dash-f2-fomento', f2Sim);
        setEl('dash-f2-fomento-sub', `${f2Apos} apos. • ${f2Nao} não`);
        setEl('dash-f2-gapa', f2Gapa);
        setEl('dash-f2-gapa-pct', `${f2GapaPct}%`);
        setEl('dash-f2-diag', f2Diag);
        setEl('dash-f2-diag-pct', `${f2DiagPct}%`);
        setEl('dash-f2-pp', f2PP);
        setEl('dash-f2-pp-pct', `${f2PPPct}%`);

        setEl('dash-step-gapa', `${f2Gapa} famílias`);
        setEl('dash-step-diag', `${f2Diag} famílias`);
        setEl('dash-step-pp', `${f2PP} famílias`);

        // Perfil das famílias (beneficiários)
        {
            const tot = families.length;
            const pct = n => tot ? `${Math.round((n / tot) * 100)}%` : '';
            const mulheres = families.filter(f => f.sexo === 'F').length;
            const homens = families.filter(f => f.sexo === 'M').length;
            const adultos = families.filter(f => f.faixaEtaria === 'Adulto').length;
            const idosos = families.filter(f => f.faixaEtaria === 'Idoso').length;
            // Pessoas alcançadas: soma de PESSOAS_NA_FAMILIA (beneficiário + demais membros da família)
            const pessoas = families.reduce((s, f) => s + (Number.isFinite(f.pessoasNa) ? f.pessoasNa : 0), 0);
            setEl('dash-demo-total', tot);
            setEl('dash-demo-pessoas', pessoas);
            setEl('dash-demo-mulheres', mulheres); setEl('dash-demo-mulheres-pct', pct(mulheres));
            setEl('dash-demo-homens', homens); setEl('dash-demo-homens-pct', pct(homens));
            setEl('dash-demo-adultos', adultos); setEl('dash-demo-adultos-pct', pct(adultos));
            setEl('dash-demo-idosos', idosos); setEl('dash-demo-idosos-pct', pct(idosos));
            setWidth('dash-demo-bar-f', tot ? (mulheres / tot) * 100 : 0);
            setWidth('dash-demo-bar-m', tot ? (homens / tot) * 100 : 0);
            setWidth('dash-demo-bar-ad', tot ? (adultos / tot) * 100 : 0);
            setWidth('dash-demo-bar-id', tot ? (idosos / tot) * 100 : 0);
        }

        // Communities Summary Table in Dashboard
        const tbody = document.getElementById('dash-communities-tbody');
        if (tbody) {
            tbody.innerHTML = '';
            COMMUNITIES.forEach(c => {
                const list = families.filter(f => f.community === c.name);
                const cAgua = list.filter(f => f.capAgua === 'Realizada').length;
                const cGapa = list.filter(f => f.capGapa === 'Realizada').length;
                const cDiag = list.filter(f => f.diagSafisp === 'Realizado').length;
                const cPP = list.filter(f => f.projetoProdStatus === 'realizado').length;
                let cObras = list.filter(f => f.statusConstrucao !== 'Não iniciada').length;

                // Acesso IEB: valores informados pela coordenação para o quadro "Andamento por comunidade"
                const ovr = !FULL_ACCESS && IEB_COMMUNITY_OVERRIDES[c.name];
                if (ovr) {
                    if (ovr.obras != null) cObras = ovr.obras;
                }

                const tr = document.createElement('tr');
                tr.className = "hover:bg-emerald-50/50 cursor-pointer transition-colors";
                tr.innerHTML = `
                    <td class="font-semibold text-slate-800">
                        <span class="flex items-center gap-2.5">
                            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background-color:${c.color}; box-shadow:0 0 0 3px ${c.color}22;"></span>
                            <span>${escapeHtml(c.shortName)}</span>
                        </span>
                    </td>
                    <td class="py-2.5 px-2 text-center font-extrabold text-slate-900">${list.length}</td>
                    <td class="py-2.5 px-2 text-center ${cAgua > 0 ? 'text-sky-700 font-bold' : 'text-slate-400'}">${cAgua}</td>
                    <td class="py-2.5 px-2 text-center ${cGapa > 0 ? 'text-indigo-700 font-bold' : 'text-slate-400'}">${cGapa}</td>
                    <td class="py-2.5 px-2 text-center ${cDiag > 0 ? 'text-emerald-700 font-bold' : 'text-slate-400'}">${cDiag}</td>
                    <td class="py-2.5 px-2 text-center ${cPP > 0 ? 'text-teal-700 font-bold' : 'text-slate-400'}">${cPP}</td>
                    <td class="py-2.5 px-2 text-center ${cObras > 0 ? 'text-amber-700 font-extrabold' : 'text-slate-400'}">${cObras}</td>
                `;
                tr.addEventListener('click', () => {
                    switchAppView('sanear');
                    resetAllFilters();
                    if (filterComunidadeEl) {
                        filterComunidadeEl.value = c.name;
                        applyFilters();
                    }
                    setTimeout(() => {
                        map.flyTo([c.lat, c.lng], 13, { duration: 1.2 });
                    }, 180);
                });
                tbody.appendChild(tr);
            });
        }
    }
    populateOverviewDashboard();

    // =========================================================================
    // 4. INITIALIZE LEAFLET MAP & BASEMAPS
    // =========================================================================

    const map = L.map('map', {
        zoomControl: false,
        attributionControl: true
    }).setView([-2.01, -52.38], 10);

    L.control.scale({ position: 'bottomleft', metric: true, imperial: false }).addTo(map);
    L.control.zoom({ position: 'bottomleft' }).addTo(map);

    const cursorCoordsEl = document.getElementById('cursor-coords');
    map.on('mousemove', (e) => {
        if (cursorCoordsEl) {
            cursorCoordsEl.textContent = `Lat: ${e.latlng.lat.toFixed(5)} | Lng: ${e.latlng.lng.toFixed(5)}`;
        }
    });

    const basemaps = {
        satellite: L.tileLayer('https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
            maxZoom: 20,
            subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
            attribution: '&copy; Google Satélite Híbrido'
        }),
        googleMaps: L.tileLayer('https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
            maxZoom: 20,
            subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
            attribution: '&copy; Google Maps'
        }),
        esriSatellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            attribution: 'Tiles &copy; Esri World Imagery'
        })
    };

    let activeBasemapKey = 'satellite';
    basemaps.satellite.addTo(map);
    map.getContainer().dataset.basemap = activeBasemapKey;

    function switchBasemap(targetKey) {
        if (!basemaps[targetKey] || targetKey === activeBasemapKey) return;
        map.removeLayer(basemaps[activeBasemapKey]);
        basemaps[targetKey].addTo(map);
        basemaps[targetKey].bringToBack();
        activeBasemapKey = targetKey;
        map.getContainer().dataset.basemap = targetKey;

        document.querySelectorAll('.basemap-toggle-btn').forEach(btn => {
            const isTarget = btn.getAttribute('data-basemap') === targetKey;
            btn.classList.toggle('active', isTarget);
        });

        document.querySelectorAll('.quick-base-btn').forEach(btn => {
            const isTarget = btn.getAttribute('data-quick-basemap') === targetKey;
            btn.classList.toggle('active', isTarget);
        });
    }

    document.querySelectorAll('.basemap-toggle-btn').forEach(btn => {
        btn.addEventListener('click', () => switchBasemap(btn.getAttribute('data-basemap')));
    });
    document.querySelectorAll('.quick-base-btn').forEach(btn => {
        btn.addEventListener('click', () => switchBasemap(btn.getAttribute('data-quick-basemap')));
    });

    // =========================================================================
    // 5. SYMBOLOGY & POPUP BUILDER
    // =========================================================================

    let currentAppView = 'overview'; // 'overview' | 'sanear' | 'safisp'
    let currentSymbologyMode = 'construcao';
    let mapHasBeenFitted = false;

    function getFamilyMarkerColor(family) {
        if (currentSymbologyMode === 'construcao') {
            if (family.statusConstrucao === 'Concluída') return { fill: '#06b6d4', color: '#164e63' };
            if (family.statusConstrucao === 'Em andamento') return { fill: '#facc15', color: '#854d0e' };
            return { fill: '#94a3b8', color: '#334155' };
        }
        if (currentSymbologyMode === 'cap_agua') {
            return family.capAgua === 'Realizada'
                ? { fill: '#0284c7', color: '#0c4a6e' }
                : { fill: '#94a3b8', color: '#334155' };
        }
        if (currentSymbologyMode === 'modelo') {
            return family.modeloCodigo === '26'
                ? { fill: '#06b6d4', color: '#164e63' }
                : { fill: '#10b981', color: '#064e3b' };
        }
        if (currentSymbologyMode === 'diag_safisp') {
            return family.diagSafisp === 'Realizado'
                ? { fill: '#0284c7', color: '#0c4a6e' }
                : { fill: '#94a3b8', color: '#334155' };
        }
        if (currentSymbologyMode === 'projeto_prod') {
            if (family.projetoProdStatus === 'realizado') return { fill: '#10b981', color: '#064e3b' };
            if (family.projetoProdStatus === 'verificacao') return { fill: '#f59e0b', color: '#78350f' };
            return { fill: '#94a3b8', color: '#334155' };
        }
        if (currentSymbologyMode === 'cap_gapa') {
            return family.capGapa === 'Realizada'
                ? { fill: '#6366f1', color: '#312e81' }
                : { fill: '#94a3b8', color: '#334155' };
        }
        if (currentSymbologyMode === 'safisp') {
            if (family.fomento === 'Sim') return { fill: '#10b981', color: '#064e3b' };
            if (family.fomento === 'Aposentado(a)') return { fill: '#9333ea', color: '#581c87' };
            return { fill: '#f43f5e', color: '#881337' };
        }
        if (currentSymbologyMode === 'comunidade') {
            const c = COMMUNITY_COLORS[family.community];
            return c ? { fill: c.fill, color: c.border } : { fill: '#10b981', color: '#064e3b' };
        }
        return { fill: '#10b981', color: '#064e3b' };
    }

    function buildFamilyPopup(family) {
        const headerBg = currentAppView === 'safisp' ? 'popup-head-safisp' : 'popup-head-sanear';

        const obrasClass = family.statusConstrucao === 'Concluída'
            ? 'bg-cyan-50 border-cyan-200 text-cyan-800'
            : family.statusConstrucao === 'Em andamento'
            ? 'bg-amber-50 border-amber-300 text-amber-800'
            : 'bg-slate-100 border-slate-200 text-slate-600';

        const fomClass = family.fomento === 'Sim'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : family.fomento === 'Aposentado(a)'
            ? 'bg-purple-50 border-purple-200 text-purple-800'
            : 'bg-rose-50 border-rose-200 text-rose-800';

        const diagBlock = family.diagnosticDesc ? `
            <div class="mt-2 p-2 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[11px]">
                <span class="font-bold text-emerald-900 block mb-0.5"><i class="fa-solid fa-seedling text-emerald-600 mr-1"></i>Atividade Produtiva</span>
                <span class="text-slate-700 leading-snug">${escapeHtml(family.diagnosticDesc)}</span>
            </div>
        ` : '';

        const gmapsUrl = `https://www.google.com/maps?q=${family.lat},${family.lng}`;

        return `
            <div class="font-sans text-slate-800 w-[308px]">
                <div class="${headerBg} text-white px-3.5 py-2.5 pr-8">
                    <span class="text-[9px] uppercase font-bold tracking-wider opacity-80 block">
                        Registro #${family.index} &bull; ${escapeHtml(COMMUNITY_SHORT[family.community] || family.community)}
                    </span>
                    <h3 class="text-[13px] font-extrabold leading-snug mt-0.5">${escapeHtml(family.beneficiary)}</h3>
                </div>

                <div class="p-3.5 space-y-2.5">
                    <div class="space-y-1 text-[11px]">
                        ${SHOW_CPF ? `
                        <div class="flex justify-between py-0.5 border-b border-slate-100">
                            <span class="text-slate-500">CPF:</span>
                            <span class="font-mono font-bold text-slate-700">${escapeHtml(family.cpf)}</span>
                        </div>
                        ` : ''}
                        <div class="flex justify-between gap-2 py-0.5 border-b border-slate-100">
                            <span class="text-slate-500 shrink-0">Modelo TS's:</span>
                            <span class="font-semibold text-right ${family.modeloCodigo === '26' ? 'text-cyan-700' : 'text-slate-700'}">${escapeHtml(family.modelo)}</span>
                        </div>
                        <div class="flex justify-between py-0.5">
                            <span class="text-slate-500">Família:</span>
                            <span class="font-semibold text-slate-700">${family.pessoasNa} pessoas &bull; R$ ${family.rendaPor}/capita</span>
                        </div>
                    </div>

                    <!-- Frente 1: Sanear TS's -->
                    <div>
                        <span class="text-[9px] uppercase font-extrabold text-emerald-800 tracking-wider block mb-1">Frente 1 &bull; Sanear (TS's)</span>
                        <div class="grid grid-cols-2 gap-1.5 text-center">
                            <div class="p-1.5 rounded-lg border ${obrasClass}">
                                <span class="text-[8px] font-bold uppercase block opacity-80">Obras de TS's</span>
                                <span class="text-[10px] font-black">${escapeHtml(family.statusConstrucao)}</span>
                            </div>
                            <div class="p-1.5 rounded-lg border ${family.capAgua === 'Realizada' ? 'bg-sky-50 border-sky-200 text-sky-800' : 'bg-slate-50 border-slate-200 text-slate-500'}">
                                <span class="text-[8px] font-bold uppercase block opacity-80">Água e Saúde</span>
                                <span class="text-[10px] font-black">${escapeHtml(family.capAguaLabel)}</span>
                            </div>
                        </div>
                    </div>

                    <!-- Frente 2: SAFISP -->
                    <div>
                        <span class="text-[9px] uppercase font-extrabold text-sky-800 tracking-wider block mb-1">Frente 2 &bull; SAFISP</span>
                        <div class="grid grid-cols-2 gap-1.5 text-center">
                            <div class="p-1.5 rounded-lg border ${fomClass}">
                                <span class="text-[8px] font-bold uppercase block opacity-80">Fomento</span>
                                <span class="text-[10px] font-black">${family.fomento === 'Sim' ? 'Aprovado' : escapeHtml(family.fomentoRaw)}</span>
                            </div>
                            <div class="p-1.5 rounded-lg border ${family.capGapa === 'Realizada' ? 'bg-indigo-50 border-indigo-200 text-indigo-800' : 'bg-slate-50 border-slate-200 text-slate-500'}">
                                <span class="text-[8px] font-bold uppercase block opacity-80">Cap. GAPA</span>
                                <span class="text-[10px] font-black">${escapeHtml(family.capGapaLabel)}</span>
                            </div>
                            <div class="p-1.5 rounded-lg border ${family.diagSafisp === 'Realizado' ? 'bg-sky-50 border-sky-200 text-sky-800' : 'bg-slate-50 border-slate-200 text-slate-500'}">
                                <span class="text-[8px] font-bold uppercase block opacity-80">Diagnóstico (1ª Vis.)</span>
                                <span class="text-[10px] font-black">${escapeHtml(family.diagSafisp)}</span>
                            </div>
                            <div class="p-1.5 rounded-lg border ${family.projetoProdStatus === 'realizado' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : family.projetoProdStatus === 'verificacao' ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-slate-50 border-slate-200 text-slate-500'}">
                                <span class="text-[8px] font-bold uppercase block opacity-80">Proj. Prod. (2ª Vis.)</span>
                                <span class="text-[10px] font-black">${escapeHtml(family.projetoProdLabel)}</span>
                            </div>
                        </div>
                    </div>

                    ${diagBlock}

                    <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
                        <span class="font-mono text-slate-500">${family.coordinatesText}</span>
                        <div class="flex items-center gap-2">
                            <button class="btn-copy-coords text-emerald-700 hover:text-emerald-900 font-bold cursor-pointer"><i class="fa-solid fa-copy mr-0.5"></i>Copiar</button>
                            <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="text-sky-700 hover:text-sky-900 font-bold"><i class="fa-solid fa-arrow-up-right-from-square mr-0.5"></i>Maps</a>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // 6. GEOGRAPHIC LAYERS
    // =========================================================================

    let brasilLayer = null;
    if (typeof data_brasil !== 'undefined') {
        brasilLayer = L.geoJSON(data_brasil, {
            style: (feature) => {
                const isPara = feature.properties && feature.properties.SIGLA_UF === 'PA';
                return {
                    color: isPara ? '#059669' : '#94a3b8',
                    weight: isPara ? 2.2 : 1,
                    opacity: isPara ? 0.95 : 0.7,
                    fillColor: isPara ? '#10b981' : '#cbd5e1',
                    fillOpacity: isPara ? 0.10 : 0.04,
                    dashArray: isPara ? '' : '3, 3'
                };
            },
            onEachFeature: (feature, layer) => {
                const p = feature.properties || {};
                layer.bindPopup(`<div class="p-3 font-sans"><h4 class="text-sm font-extrabold text-slate-800">${escapeHtml(p.NM_UF)} (${escapeHtml(p.SIGLA_UF)})</h4><p class="text-[11px] text-slate-600 mt-0.5">Região ${escapeHtml(p.NM_REGIA)}</p></div>`);
            }
        });
    }

    let portoDeMozLayer = null;
    if (typeof data_porto_de_moz !== 'undefined') {
        portoDeMozLayer = L.geoJSON(data_porto_de_moz, {
            style: { color: '#f59e0b', weight: 2.5, opacity: 0.92, fillColor: '#fbbf24', fillOpacity: 0.04 },
            onEachFeature: (feature, layer) => {
                const name = (feature.properties && feature.properties.NM_MUN) || "Porto de Moz";
                const area = (feature.properties && feature.properties.AREA_KM2) ? Number(feature.properties.AREA_KM2).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : "17.422";
                layer.bindPopup(`<div class="p-3 font-sans"><span class="text-[10px] uppercase font-bold text-amber-700">Limite Municipal</span><h4 class="text-sm font-extrabold text-slate-800 mt-0.5">${escapeHtml(name)} — PA</h4><p class="text-[11px] text-slate-600">Área: <strong>${area} km²</strong></p></div>`);
            }
        }).addTo(map);
    }

    let resexLayer = null;
    if (typeof data_resex_verde_para_sempre !== 'undefined') {
        resexLayer = L.geoJSON(data_resex_verde_para_sempre, {
            style: { color: '#22c55e', weight: 2.2, opacity: 0.92, fillColor: '#16a34a', fillOpacity: 0.12 },
            onEachFeature: (feature, layer) => {
                layer.bindPopup(`<div class="p-3 font-sans max-w-[240px]"><span class="text-[10px] uppercase font-bold text-emerald-700">Unidade de Conservação</span><h4 class="text-sm font-extrabold text-slate-800 mt-0.5">Resex Verde para Sempre</h4><p class="text-[11px] text-slate-600 mt-1">Reserva Extrativista Federal.</p></div>`);
            }
        }).addTo(map);
    }

    let riversLayer = null;
    if (typeof data_rios_principais !== 'undefined') {
        riversLayer = L.geoJSON(data_rios_principais, {
            // Linha fina, tracejada e discreta: os mapas de fundo já trazem os rios e seus nomes
            style: { color: '#7DD3FC', weight: 1, opacity: 0.6, dashArray: '4 5', lineCap: 'round', lineJoin: 'round' },
            onEachFeature: (feature, layer) => {
                const name = (feature.properties && feature.properties.NORIOCOMP) || "Rio Principal";
                layer.on('mouseover', () => layer.setStyle({ weight: 1.8, opacity: 0.95 }));
                layer.on('mouseout', () => layer.setStyle({ weight: 1, opacity: 0.6 }));
                layer.bindPopup(`<div class="p-2.5 font-sans"><span class="text-[10px] uppercase font-bold text-sky-600">Hidrografia</span><h4 class="text-xs font-extrabold text-slate-800 mt-0.5">${escapeHtml(name)}</h4></div>`);
            }
        }).addTo(map);
    }

    const communitiesLayer = L.layerGroup().addTo(map);
    const communityMarkersByName = {};

    function renderCommunitiesLayer() {
        communitiesLayer.clearLayers();
        COMMUNITIES.forEach(c => {
            const list = families.filter(f => f.community === c.name);
            const commIcon = L.divIcon({
                html: `<div class="w-8 h-8 rounded-xl bg-sky-600 text-white border-2 border-white flex items-center justify-center shadow-lg hover:scale-110 transition-transform cursor-pointer" title="${escapeHtml(c.name)}"><i class="fa-solid fa-house-chimney text-xs"></i></div>`,
                className: 'custom-comm-pin',
                iconSize: [32, 32],
                iconAnchor: [16, 16]
            });

            const marker = L.marker([c.lat, c.lng], { icon: commIcon, zIndexOffset: 300 });
            marker.bindPopup(`
                <div class="p-3.5 font-sans min-w-[225px]">
                    <span class="text-[10px] uppercase font-bold text-sky-600 block">Comunidade</span>
                    <h3 class="text-sm font-extrabold text-slate-900 mt-0.5">${escapeHtml(c.name)}</h3>
                    <div class="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                        <div class="bg-slate-50 p-1.5 rounded-lg border border-slate-200"><span class="text-[9px] text-slate-500 block">Famílias</span><strong>${list.length}</strong></div>
                        <div class="bg-amber-50 p-1.5 rounded-lg border border-amber-200"><span class="text-[9px] text-amber-700 block">Obras TS's</span><strong>${list.filter(f => f.statusConstrucao !== 'Não iniciada').length}</strong></div>
                        <div class="bg-sky-50 p-1.5 rounded-lg border border-sky-200"><span class="text-[9px] text-sky-700 block">Água/Saúde</span><strong>${list.filter(f => f.capAgua === 'Realizada').length}</strong></div>
                        <div class="bg-indigo-50 p-1.5 rounded-lg border border-indigo-200"><span class="text-[9px] text-indigo-700 block">GAPA</span><strong>${list.filter(f => f.capGapa === 'Realizada').length}</strong></div>
                    </div>
                    <button class="btn-popup-filter-comm mt-2.5 w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer">Filtrar esta comunidade</button>
                </div>
            `);
            marker.on('popupopen', (e) => {
                const btn = e.popup.getElement().querySelector('.btn-popup-filter-comm');
                if (btn) {
                    btn.addEventListener('click', () => {
                        if (filterComunidadeEl) {
                            filterComunidadeEl.value = c.name;
                            applyFilters();
                            marker.closePopup();
                        }
                    });
                }
            });
            communitiesLayer.addLayer(marker);
            communityMarkersByName[c.name] = { marker, latlng: [c.lat, c.lng] };
        });
    }
    renderCommunitiesLayer();

    const clusterGroup = L.markerClusterGroup({
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: true,
        maxClusterRadius: 34,
        spiderfyDistanceMultiplier: 1.6,
        iconCreateFunction: (cluster) => {
            const count = cluster.getChildCount();
            let cClass = 'marker-cluster-small';
            if (count > 12) cClass = 'marker-cluster-medium';
            if (count > 28) cClass = 'marker-cluster-large';
            return new L.DivIcon({
                html: '<div><span>' + count + '</span></div>',
                className: 'marker-cluster ' + cClass,
                iconSize: new L.Point(36, 36)
            });
        }
    });

    const standardFamiliesGroup = L.layerGroup();
    let familyMarkersById = {};
    let isClusterEnabled = true;
    let activePulseMarker = null;

    function createFamilyMarker(family) {
        if (!family.hasCoords) return null;
        const style = getFamilyMarkerColor(family);
        const marker = L.circleMarker([family.lat, family.lng], {
            radius: 7,
            fillColor: style.fill,
            color: '#ffffff',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.94
        });

        marker.bindTooltip(`${family.beneficiary} (${COMMUNITY_SHORT[family.community] || family.community})`, {
            direction: 'top',
            offset: [0, -6]
        });

        marker.bindPopup(buildFamilyPopup(family), { maxWidth: 325 });
        marker.on('popupopen', (e) => {
            const btnCopy = e.popup.getElement().querySelector('.btn-copy-coords');
            if (btnCopy) {
                btnCopy.addEventListener('click', () => {
                    const coordStr = `${family.lat}, ${family.lng}`;
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(coordStr).catch(() => {});
                    }
                    showToast(`Coordenadas copiadas: ${coordStr}`, 'success', 2400);
                });
            }
        });

        familyMarkersById[family.id] = marker;
        return marker;
    }

    function renderFamiliesLayers(filteredList) {
        clusterGroup.clearLayers();
        standardFamiliesGroup.clearLayers();
        familyMarkersById = {};

        filteredList.filter(f => f.hasCoords).forEach(family => {
            const marker = createFamilyMarker(family);
            if (marker) {
                clusterGroup.addLayer(marker);
                standardFamiliesGroup.addLayer(marker);
            }
        });

        if (map.hasLayer(clusterGroup)) map.removeLayer(clusterGroup);
        if (map.hasLayer(standardFamiliesGroup)) map.removeLayer(standardFamiliesGroup);

        const famCheckbox = document.querySelector('[data-layer="Famílias"]');
        if (!famCheckbox || famCheckbox.checked) {
            if (isClusterEnabled) clusterGroup.addTo(map);
            else standardFamiliesGroup.addTo(map);
        }
    }

    renderFamiliesLayers(families);

    // =========================================================================
    // 7. LEGEND & NORTH ARROW
    // =========================================================================

    const legendControl = L.control({ position: 'bottomright' });
    let legendDiv;

    legendControl.onAdd = function () {
        legendDiv = L.DomUtil.create('div', 'legend-control select-none');
        L.DomEvent.disableClickPropagation(legendDiv);
        updateLegendContent();
        return legendDiv;
    };
    legendControl.addTo(map);

    function updateLegendContent() {
        if (!legendDiv) return;
        let themeTitle = "Construção de TS's";
        let themeItems = "";

        if (currentSymbologyMode === 'construcao') {
            themeTitle = "Construção de TS's";
            themeItems = `
                <div class="legend-item"><span class="legend-color" style="background-color: #facc15;"></span><span>Iniciada / Em andamento</span></div>
                <div class="legend-item"><span class="legend-color" style="background-color: #06b6d4;"></span><span>Concluída</span></div>
                <div class="legend-item"><span class="legend-color" style="background-color: #94a3b8;"></span><span>Não iniciada</span></div>
            `;
        } else if (currentSymbologyMode === 'cap_agua') {
            themeTitle = "Cap. Água e Saúde";
            themeItems = `
                <div class="legend-item"><span class="legend-color" style="background-color: #0284c7;"></span><span>Realizada (Sim)</span></div>
                <div class="legend-item"><span class="legend-color" style="background-color: #94a3b8;"></span><span>Pendente</span></div>
            `;
        } else if (currentSymbologyMode === 'modelo') {
            themeTitle = "Modelos de TS's";
            themeItems = `
                <div class="legend-item"><span class="legend-color" style="background-color: #10b981;"></span><span>Mod. 24 — Terra Firme</span></div>
                <div class="legend-item"><span class="legend-color" style="background-color: #06b6d4;"></span><span>Mod. 26 — Várzea</span></div>
            `;
        } else if (currentSymbologyMode === 'diag_safisp') {
            themeTitle = "Diagnóstico (1ª Visita)";
            themeItems = `
                <div class="legend-item"><span class="legend-color" style="background-color: #0284c7;"></span><span>Realizado (Sim)</span></div>
                <div class="legend-item"><span class="legend-color" style="background-color: #94a3b8;"></span><span>Aguardando</span></div>
            `;
        } else if (currentSymbologyMode === 'projeto_prod') {
            themeTitle = "Proj. Produtivo (2ª Visita)";
            themeItems = `
                <div class="legend-item"><span class="legend-color" style="background-color: #10b981;"></span><span>Realizado (Sim)</span></div>
                <div class="legend-item"><span class="legend-color" style="background-color: #f59e0b;"></span><span>Pendente / Não estava</span></div>
                <div class="legend-item"><span class="legend-color" style="background-color: #94a3b8;"></span><span>Aguardando</span></div>
            `;
        } else if (currentSymbologyMode === 'cap_gapa') {
            themeTitle = "Cap. GAPA (Etapa 3)";
            themeItems = `
                <div class="legend-item"><span class="legend-color" style="background-color: #6366f1;"></span><span>Realizada (Sim)</span></div>
                <div class="legend-item"><span class="legend-color" style="background-color: #94a3b8;"></span><span>Pendente</span></div>
            `;
        } else if (currentSymbologyMode === 'safisp') {
            themeTitle = "Fomento Rural";
            themeItems = `
                <div class="legend-item"><span class="legend-color" style="background-color: #10b981;"></span><span>Aprovado (Sim)</span></div>
                <div class="legend-item"><span class="legend-color" style="background-color: #9333ea;"></span><span>Aposentado(a)</span></div>
                <div class="legend-item"><span class="legend-color" style="background-color: #f43f5e;"></span><span>Não</span></div>
            `;
        } else if (currentSymbologyMode === 'comunidade') {
            themeTitle = "Comunidades";
            themeItems = COMMUNITIES.map(c => `<div class="legend-item"><span class="legend-color" style="background-color:${c.color};"></span><span class="truncate">${escapeHtml(c.shortName)}</span></div>`).join('');
        }

        const isCollapsed = legendDiv.classList.contains('collapsed');
        legendDiv.innerHTML = `
            <div class="legend-header" title="Recolher/expandir legenda">
                <h4>Legenda &bull; ${themeTitle}</h4>
                <i class="legend-chevron fa-solid fa-chevron-down text-[10px] text-slate-400"></i>
            </div>
            <div class="legend-body space-y-1">
                ${themeItems}
                <div class="border-t border-slate-200/80 my-1.5 pt-1.5 space-y-1">
                    <div class="legend-item"><span class="legend-square bg-sky-600 text-white flex items-center justify-center text-[8px]"><i class="fa-solid fa-house"></i></span><span>Comunidades (${COMMUNITIES.length})</span></div>
                    <div class="legend-item"><span class="legend-line" style="background: none; height: 0; border-top: 1.5px dashed #38bdf8;"></span><span>Rios Principais</span></div>
                    <div class="legend-item"><span class="legend-square border-2 border-emerald-500 bg-emerald-500/20"></span><span>Resex Verde para Sempre</span></div>
                    <div class="legend-item"><span class="legend-square border-2 border-amber-500 bg-amber-400/15"></span><span>Porto de Moz</span></div>
                </div>
            </div>
        `;
        if (isCollapsed) legendDiv.classList.add('collapsed');
        const header = legendDiv.querySelector('.legend-header');
        if (header) header.addEventListener('click', () => legendDiv.classList.toggle('collapsed'));
    }

    const northArrow = L.control({ position: 'topright' });
    northArrow.onAdd = function () {
        const div = L.DomUtil.create('div', 'north-arrow-control');
        div.title = "Norte Geográfico";
        // Rosa dos ventos: branca sobre satélite (fundo escuro), cinza sobre Google Maps (fundo claro) — ver styles.css
        div.innerHTML = '<img src="assets/rosa_dos_ventos.webp" class="north-arrow-img" alt="Rosa dos ventos — Norte para cima" width="240" height="240">';
        return div;
    };
    northArrow.addTo(map);

    // =========================================================================
    // 8. WORKFRONT & VIEW SWITCHER (OVERVIEW | SANEAR TS's | SAFISP)
    // =========================================================================

    const viewDashboard = document.getElementById('view-dashboard');
    const viewMap = document.getElementById('view-map');
    const sidebar = document.getElementById('sidebar');
    const sidebarFrontHeader = document.getElementById('sidebar-front-header');
    const sidebarFrontIcon = document.getElementById('sidebar-front-icon');
    const sidebarFrontKicker = document.getElementById('sidebar-front-kicker');
    const sidebarFrontTitle = document.getElementById('sidebar-front-title');
    const frontPanelSanear = document.getElementById('front-panel-sanear');
    const frontPanelSafisp = document.getElementById('front-panel-safisp');
    const filtersGroupSanear = document.getElementById('filters-group-sanear');
    const filtersGroupSafisp = document.getElementById('filters-group-safisp');

    function setSymbologyRadio(mode) {
        currentSymbologyMode = mode;
        const radio = document.querySelector(`input[name="symbology-mode"][value="${mode}"]`);
        if (radio) radio.checked = true;
        updateLegendContent();
    }

    function switchAppView(targetView) {
        currentAppView = targetView;

        // Update top navigation pills
        document.querySelectorAll('[data-nav-view]').forEach(btn => {
            const v = btn.getAttribute('data-nav-view');
            btn.classList.remove('active-overview', 'active-sanear', 'active-safisp', 'text-slate-600');
            if (v === targetView) {
                btn.classList.add(v === 'overview' ? 'active-overview' : v === 'sanear' ? 'active-sanear' : 'active-safisp');
            } else {
                btn.classList.add('text-slate-600');
            }
        });

        if (targetView === 'overview') {
            if (viewDashboard) viewDashboard.classList.remove('hidden');
            if (viewMap) viewMap.classList.add('hidden');
            return;
        }

        // Entering Map View ('sanear' or 'safisp')
        if (viewDashboard) viewDashboard.classList.add('hidden');
        if (viewMap) viewMap.classList.remove('hidden');

        // Configure sidebar theme & visible front panels
        const isSafisp = targetView === 'safisp';
        if (sidebar) sidebar.classList.toggle('mode-safisp', isSafisp);

        if (sidebarFrontHeader) {
            sidebarFrontHeader.className = isSafisp ? 'front-header is-safisp' : 'front-header';
        }
        if (sidebarFrontIcon) {
            sidebarFrontIcon.innerHTML = isSafisp ? '<i class="fa-solid fa-seedling"></i>' : '<i class="fa-solid fa-droplet"></i>';
        }
        if (sidebarFrontKicker) {
            sidebarFrontKicker.textContent = isSafisp ? 'Frente 2 de Execução' : 'Frente 1 de Execução';
        }
        if (sidebarFrontTitle) {
            sidebarFrontTitle.textContent = isSafisp ? 'SAFISP — Fomento Rural' : "Sanear — Construção de TS's";
        }

        if (frontPanelSanear) frontPanelSanear.classList.toggle('hidden', isSafisp);
        if (frontPanelSafisp) frontPanelSafisp.classList.toggle('hidden', !isSafisp);
        if (filtersGroupSanear) filtersGroupSanear.classList.toggle('hidden', isSafisp);
        if (filtersGroupSafisp) filtersGroupSafisp.classList.toggle('hidden', !isSafisp);

        // Show only relevant symbology options for the active workfront (keeps Camadas super clean!)
        document.querySelectorAll('[data-sym-group]').forEach(el => {
            const grp = el.getAttribute('data-sym-group');
            const show = grp === 'both' || grp === targetView;
            el.classList.toggle('hidden', !show);
        });

        // Clear cross-front filters cleanly and choose default symbology for that front
        resetAllFilters(true);
        setSymbologyRadio(isSafisp ? 'diag_safisp' : 'construcao');
        applyFilters();

        // Ensure Leaflet recalculates viewport dimensions cleanly
        setTimeout(() => {
            map.invalidateSize();
            if (!mapHasBeenFitted) {
                const markers = Object.values(familyMarkersById);
                if (markers.length > 0) {
                    map.fitBounds(L.featureGroup(markers).getBounds(), { padding: [50, 50] });
                    mapHasBeenFitted = true;
                }
            }
        }, 60);
    }

    document.querySelectorAll('[data-nav-view]').forEach(btn => {
        btn.addEventListener('click', () => switchAppView(btn.getAttribute('data-nav-view')));
    });

    const btnEnterSanear = document.getElementById('btn-enter-sanear');
    if (btnEnterSanear) btnEnterSanear.addEventListener('click', () => switchAppView('sanear'));
    const btnEnterSafisp = document.getElementById('btn-enter-safisp');
    if (btnEnterSafisp) btnEnterSafisp.addEventListener('click', () => switchAppView('safisp'));
    const btnBackOverview = document.getElementById('btn-back-overview');
    if (btnBackOverview) btnBackOverview.addEventListener('click', () => switchAppView('overview'));

    // =========================================================================
    // 9. OVERLAYS & LAYER CONTROLS
    // =========================================================================

    const overlayLayers = {
        "Famílias": clusterGroup,
        "Comunidades": communitiesLayer,
        "Rios Principais": riversLayer,
        "Resex Verde para Sempre": resexLayer,
        "Porto de Moz": portoDeMozLayer,
        "Brasil": brasilLayer
    };

    document.querySelectorAll('[data-layer]').forEach(checkbox => {
        checkbox.addEventListener('change', () => {
            const layerKey = checkbox.getAttribute('data-layer');
            const isChecked = checkbox.checked;
            if (layerKey === "Famílias") {
                const target = isClusterEnabled ? clusterGroup : standardFamiliesGroup;
                if (isChecked) map.addLayer(target);
                else map.removeLayer(target);
            } else if (overlayLayers[layerKey]) {
                if (isChecked) {
                    map.addLayer(overlayLayers[layerKey]);
                    if (layerKey === "Brasil") overlayLayers[layerKey].bringToBack();
                } else {
                    map.removeLayer(overlayLayers[layerKey]);
                }
            }
        });
    });

    const btnZoomPara = document.getElementById('btn-zoom-para');
    if (btnZoomPara && brasilLayer) {
        btnZoomPara.addEventListener('click', () => {
            const brCb = document.querySelector('[data-layer="Brasil"]');
            if (brCb && !brCb.checked) {
                brCb.checked = true;
                map.addLayer(brasilLayer);
                brasilLayer.bringToBack();
            }
            map.flyTo([-3.8, -52.5], 6, { duration: 1.3 });
            showToast('Visualizando contexto estadual do Pará', 'info');
        });
    }

    const toggleClusterCb = document.getElementById('toggle-cluster');
    if (toggleClusterCb) {
        toggleClusterCb.addEventListener('change', (e) => {
            isClusterEnabled = e.target.checked;
            applyFilters();
        });
    }

    document.querySelectorAll('input[name="symbology-mode"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
            currentSymbologyMode = e.target.value;
            updateLegendContent();
            applyFilters();
        });
    });

    // =========================================================================
    // 10. SIDEBAR STATS & FILTER ENGINE
    // =========================================================================

    const filterSigEl = document.getElementById('filter-sig');
    const filterComunidadeEl = document.getElementById('filter-comunidade');
    const filterConstrucaoEl = document.getElementById('filter-construcao');
    const filterCapAguaEl = document.getElementById('filter-cap-agua');
    const filterModeloEl = document.getElementById('filter-modelo');
    const filterSafispEl = document.getElementById('filter-safisp');
    const filterCapGapaEl = document.getElementById('filter-cap-gapa');
    const filterDiagSafispEl = document.getElementById('filter-diag-safisp');
    const filterProjetoProdEl = document.getElementById('filter-projeto-prod');
    const activeFilterBanner = document.getElementById('active-filter-banner');
    const activeFilterText = document.getElementById('active-filter-text');

    const allFilterSelects = [
        filterSigEl, filterComunidadeEl, filterConstrucaoEl, filterCapAguaEl,
        filterModeloEl, filterSafispEl, filterCapGapaEl, filterDiagSafispEl, filterProjetoProdEl
    ];

    function populateFilterOptionCounts() {
        const setOpt = (sel, val, label) => {
            if (!sel) return;
            const opt = sel.querySelector(`option[value="${val}"]`);
            if (opt) opt.textContent = label;
        };

        setOpt(filterComunidadeEl, 'all', `Todas as comunidades (${totalFamiliesCount})`);
        COMMUNITIES.forEach(c => setOpt(filterComunidadeEl, c.name, `${c.shortName} (${families.filter(f => f.community === c.name).length})`));

        setOpt(filterSigEl, 'all', `Todas as famílias (${totalFamiliesCount})`);
        setOpt(filterSigEl, 'georreferenciada', `Com GPS — No Mapa (${mappedFamiliesCount})`);
        setOpt(filterSigEl, 'pendente_gps', `Pendente Coleta GPS (${pendingGpsCount})`);

        const cAnd = families.filter(f => f.statusConstrucao === 'Em andamento').length;
        const cConc = families.filter(f => f.statusConstrucao === 'Concluída').length;
        const cNao = families.filter(f => f.statusConstrucao === 'Não iniciada').length;
        setOpt(filterConstrucaoEl, 'Em andamento', `Iniciada / Em andamento (${cAnd})`);
        setOpt(filterConstrucaoEl, 'Concluída', `Concluída (${cConc})`);
        setOpt(filterConstrucaoEl, 'Não iniciada', `Não iniciada (${cNao})`);

        const cAgua = families.filter(f => f.capAgua === 'Realizada').length;
        setOpt(filterCapAguaEl, 'Realizada', `Realizada — Sim (${cAgua})`);
        setOpt(filterCapAguaEl, 'Pendente', `Pendente (${totalFamiliesCount - cAgua})`);

        setOpt(filterModeloEl, '24', `Modelo 24 — Terra Firme (${families.filter(f => f.modeloCodigo === '24').length})`);
        setOpt(filterModeloEl, '26', `Modelo 26 — Várzea (${families.filter(f => f.modeloCodigo === '26').length})`);

        const cFomSim = families.filter(f => f.fomento === 'Sim').length;
        const cFomApos = families.filter(f => f.fomento === 'Aposentado(a)').length;
        setOpt(filterSafispEl, 'Sim', `Aprovado — Sim (${cFomSim})`);
        setOpt(filterSafispEl, 'Aposentado', `Aposentado(a) (${cFomApos})`);
        setOpt(filterSafispEl, 'NaoOuPendente', `Não (${totalFamiliesCount - cFomSim - cFomApos})`);

        const cGapa = families.filter(f => f.capGapa === 'Realizada').length;
        setOpt(filterCapGapaEl, 'Realizada', `Realizada — Sim (${cGapa})`);
        setOpt(filterCapGapaEl, 'Pendente', `Pendente (${totalFamiliesCount - cGapa})`);

        const cDS = families.filter(f => f.diagSafisp === 'Realizado').length;
        setOpt(filterDiagSafispEl, 'Realizado', `Realizado — Sim (${cDS})`);
        setOpt(filterDiagSafispEl, 'Aguardando', `Aguardando (${totalFamiliesCount - cDS})`);

        const cPP = families.filter(f => f.projetoProdStatus === 'realizado').length;
        const cPPVer = families.filter(f => f.projetoProdStatus === 'verificacao').length;
        setOpt(filterProjetoProdEl, 'realizado', `Realizado — Sim (${cPP})`);
        setOpt(filterProjetoProdEl, 'verificacao', `Pendente / Não estava (${cPPVer})`);
        setOpt(filterProjetoProdEl, 'aguardando', `Aguardando (${totalFamiliesCount - cPP - cPPVer})`);
    }
    populateFilterOptionCounts();

    function updateSidebarStats(list) {
        const total = list.length;
        const georef = list.filter(f => f.hasCoords).length;
        const pendGps = total - georef;

        // Base dos percentuais (famílias no sistema, não a meta de 344)
        const isFiltered = total !== totalFamiliesCount;
        document.querySelectorAll('.pct-filter').forEach(el => { el.textContent = isFiltered ? ' (com o filtro aplicado)' : ''; });

        // Frente 1: Sanear (TS's)
        setEl('sig-pct-badge', `${total} famílias`);
        setEl('stat-sig-cadastrada', georef);
        setEl('stat-sig-naocadastrada', pendGps);
        setEl('stat-mod-24', list.filter(f => f.modeloCodigo === '24').length);
        setEl('stat-mod-26', list.filter(f => f.modeloCodigo === '26').length);

        let tsNao = list.filter(f => f.statusConstrucao === 'Não iniciada').length;
        let tsAnd = list.filter(f => f.statusConstrucao === 'Em andamento').length;
        let tsConc = list.filter(f => f.statusConstrucao === 'Concluída').length;
        // Acesso IEB: as obras a mais pertencem à comunidade Por ti meu Deus; entram quando ela está inteira na seleção
        // (sem filtro ou com o filtro dessa comunidade)
        if (!FULL_ACCESS) {
            const inList = new Set(list);
            const extraComm = families.filter(f => f.community === IEB_TS_INICIADAS_COMUNIDADE);
            if (extraComm.length && extraComm.every(f => inList.has(f))) {
                const extraAnd = Math.min(IEB_TS_INICIADAS_EXTRA, tsNao);
                tsAnd += extraAnd; tsNao -= extraAnd;
            }
        }
        setEl('stat-ts-naoiniciada', tsNao);
        setEl('stat-ts-emandamento', tsAnd);
        setEl('stat-ts-concluida', tsConc);
        setEl('ts-pct-badge', tsConc > 0 ? `${Math.round((tsConc / Math.max(1, total)) * 100)}% concluídas` : tsAnd > 0 ? `${tsAnd} iniciadas` : 'Não iniciadas');
        setWidth('ts-bar-conc', total ? (tsConc / total) * 100 : 0);
        setWidth('ts-bar-and', total ? (tsAnd / total) * 100 : 0);
        setWidth('ts-bar-nao', total ? (tsNao / total) * 100 : 0);

        const aguaSim = list.filter(f => f.capAgua === 'Realizada').length;
        const aguaPct = total ? Math.round((aguaSim / total) * 100) : 0;
        setEl('stat-cap-agua-sim', aguaSim);
        setEl('stat-cap-agua-pend', total - aguaSim);
        setEl('cap-agua-pct', `${aguaPct}%`);
        setWidth('cap-agua-bar', aguaPct);

        // Frente 2: SAFISP
        const fomSim = list.filter(f => f.fomento === 'Sim').length;
        const fomApos = list.filter(f => f.fomento === 'Aposentado(a)').length;
        const fomNao = total - fomSim - fomApos;
        const fomPct = total ? Math.round((fomSim / total) * 100) : 0;
        setEl('stat-safisp-cadastrado', fomSim);
        setEl('stat-safisp-aposentado', fomApos);
        setEl('stat-safisp-naocadastrado', fomNao);
        setEl('safisp-pct-badge', `${fomPct}% Sim`);
        setWidth('safisp-progress-bar', total ? (fomSim / total) * 100 : 0);
        setWidth('safisp-bar-apos', total ? (fomApos / total) * 100 : 0);
        setWidth('safisp-bar-nao', total ? (fomNao / total) * 100 : 0);

        const gapaSim = list.filter(f => f.capGapa === 'Realizada').length;
        const gapaPct = total ? Math.round((gapaSim / total) * 100) : 0;
        setEl('stat-cap-gapa-sim', gapaSim);
        setEl('stat-cap-gapa-pend', total - gapaSim);
        setEl('cap-gapa-pct', `${gapaPct}%`);
        setWidth('cap-gapa-bar', gapaPct);

        const dsSim = list.filter(f => f.diagSafisp === 'Realizado').length;
        const dsPct = total ? Math.round((dsSim / total) * 100) : 0;
        setEl('stat-diag-safisp-sim', dsSim);
        setEl('stat-diag-safisp-pend', total - dsSim);
        setEl('diag-safisp-pct', `${dsPct}%`);
        setWidth('diag-safisp-bar', dsPct);

        const ppSim = list.filter(f => f.projetoProdStatus === 'realizado').length;
        const ppVer = list.filter(f => f.projetoProdStatus === 'verificacao').length;
        const ppAg = total - ppSim - ppVer;
        const ppPct = total ? Math.round((ppSim / total) * 100) : 0;
        setEl('stat-pp-sim', ppSim);
        setEl('stat-pp-verif', ppVer);
        setEl('stat-pp-aguard', ppAg);
        setEl('pp-pct-badge', `${ppPct}%`);
        setWidth('pp-bar-ok', total ? (ppSim / total) * 100 : 0);
        setWidth('pp-bar-verif', total ? (ppVer / total) * 100 : 0);

        // Filter badge & communities mini list
        setEl('filtered-count-badge', total);
        setEl('filtered-mapped-sub', FULL_ACCESS ? `(${georef} no mapa • ${pendGps} sem GPS)` : `(${georef} no mapa)`);

        const summaryContainer = document.getElementById('panel-communities-summary');
        if (summaryContainer) {
            summaryContainer.innerHTML = '';
            COMMUNITIES.forEach(c => {
                const count = list.filter(f => f.community === c.name).length;
                const item = document.createElement('div');
                item.className = "flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white border border-slate-100 hover:border-emerald-300 cursor-pointer transition-colors";
                item.innerHTML = `
                    <span class="flex items-center gap-1.5 font-semibold text-slate-700 truncate">
                        <span class="w-2 h-2 rounded-full shrink-0" style="background-color:${c.color};"></span>
                        <span class="truncate">${escapeHtml(c.shortName)}</span>
                    </span>
                    <span class="font-extrabold text-slate-800 text-[11px] shrink-0">${count}</span>
                `;
                item.addEventListener('click', () => {
                    if (filterComunidadeEl) {
                        filterComunidadeEl.value = (filterComunidadeEl.value === c.name) ? 'all' : c.name;
                        applyFilters();
                    }
                });
                summaryContainer.appendChild(item);
            });
        }
    }

    let currentFilteredList = families.slice();

    function applyFilters() {
        const sigVal = filterSigEl ? filterSigEl.value : 'all';
        const commVal = filterComunidadeEl ? filterComunidadeEl.value : 'all';
        const consVal = filterConstrucaoEl ? filterConstrucaoEl.value : 'all';
        const aguaVal = filterCapAguaEl ? filterCapAguaEl.value : 'all';
        const modVal = filterModeloEl ? filterModeloEl.value : 'all';
        const fomVal = filterSafispEl ? filterSafispEl.value : 'all';
        const gapaVal = filterCapGapaEl ? filterCapGapaEl.value : 'all';
        const dsVal = filterDiagSafispEl ? filterDiagSafispEl.value : 'all';
        const ppVal = filterProjetoProdEl ? filterProjetoProdEl.value : 'all';

        const filtered = families.filter(f => {
            if (sigVal === 'georreferenciada' && !f.hasCoords) return false;
            if (sigVal === 'pendente_gps' && f.hasCoords) return false;
            if (commVal !== 'all' && f.community !== commVal) return false;
            if (consVal !== 'all' && f.statusConstrucao !== consVal) return false;
            if (aguaVal !== 'all' && f.capAgua !== aguaVal) return false;
            if (modVal !== 'all' && f.modeloCodigo !== modVal) return false;
            if (fomVal === 'Sim' && f.fomento !== 'Sim') return false;
            if (fomVal === 'Aposentado' && f.fomento !== 'Aposentado(a)') return false;
            if (fomVal === 'NaoOuPendente' && (f.fomento === 'Sim' || f.fomento === 'Aposentado(a)')) return false;
            if (gapaVal !== 'all' && f.capGapa !== gapaVal) return false;
            if (dsVal !== 'all' && f.diagSafisp !== dsVal) return false;
            if (ppVal !== 'all' && f.projetoProdStatus !== ppVal) return false;
            return true;
        });

        currentFilteredList = filtered;
        renderFamiliesLayers(filtered);
        updateSidebarStats(filtered);
        populateTable(filtered);

        const hasAny = [sigVal, commVal, consVal, aguaVal, modVal, fomVal, gapaVal, dsVal, ppVal].some(v => v !== 'all');
        if (activeFilterBanner && activeFilterText) {
            if (hasAny) {
                const georef = filtered.filter(f => f.hasCoords).length;
                activeFilterText.textContent = sigVal === 'pendente_gps'
                    ? `${filtered.length} famílias aguardando GPS (clique em Tabela)`
                    : `Filtro ativo: ${filtered.length} famílias (${georef} no mapa)`;
                activeFilterBanner.classList.remove('hidden');
            } else {
                activeFilterBanner.classList.add('hidden');
            }
        }
    }

    function resetAllFilters(silent = false) {
        allFilterSelects.forEach(el => { if (el) el.value = 'all'; });
        if (!silent) applyFilters();
    }

    allFilterSelects.forEach(el => { if (el) el.addEventListener('change', applyFilters); });

    const btnResetFilters = document.getElementById('btn-reset-filters');
    if (btnResetFilters) btnResetFilters.addEventListener('click', () => resetAllFilters(false));
    const btnBannerClear = document.getElementById('btn-banner-clear');
    if (btnBannerClear) btnBannerClear.addEventListener('click', () => resetAllFilters(false));
    const btnBannerTable = document.getElementById('btn-banner-table');
    if (btnBannerTable) btnBannerTable.addEventListener('click', () => openTableDrawer(currentFilteredList));

    // Quick filter bindings (auto-switches symbology too when helpful!)
    const bindQuickFilter = (btnId, selectEl, targetValue, symbologyMode = null, extraCb = null) => {
        const btn = document.getElementById(btnId);
        if (btn && selectEl) {
            btn.addEventListener('click', () => {
                const activating = selectEl.value !== targetValue;
                selectEl.value = activating ? targetValue : 'all';
                if (activating && symbologyMode) setSymbologyRadio(symbologyMode);
                applyFilters();
                if (activating && extraCb) extraCb();
            });
        }
    };

    // Frente 1 Quick Filters
    bindQuickFilter('btn-quick-ts-and', filterConstrucaoEl, 'Em andamento', 'construcao');
    bindQuickFilter('btn-quick-ts-conc', filterConstrucaoEl, 'Concluída', 'construcao');
    bindQuickFilter('btn-quick-ts-nao', filterConstrucaoEl, 'Não iniciada', 'construcao');
    bindQuickFilter('btn-quick-cap-agua-sim', filterCapAguaEl, 'Realizada', 'cap_agua');
    bindQuickFilter('btn-quick-cap-agua-pend', filterCapAguaEl, 'Pendente', 'cap_agua');
    bindQuickFilter('btn-quick-sig-cad', filterSigEl, 'georreferenciada');
    bindQuickFilter('btn-quick-sig-nao', filterSigEl, 'pendente_gps', null, () => {
        showToast(`${pendingGpsCount} famílias cadastradas aguardando coleta GPS. Clique em "Tabela" para consultá-las.`, 'warning', 4200);
    });
    bindQuickFilter('btn-quick-mod24', filterModeloEl, '24', 'modelo');
    bindQuickFilter('btn-quick-mod26', filterModeloEl, '26', 'modelo');

    // Frente 2 Quick Filters
    bindQuickFilter('btn-quick-safisp-cad', filterSafispEl, 'Sim', 'safisp');
    bindQuickFilter('btn-quick-safisp-apos', filterSafispEl, 'Aposentado', 'safisp');
    bindQuickFilter('btn-quick-safisp-nao', filterSafispEl, 'NaoOuPendente', 'safisp');
    bindQuickFilter('btn-quick-cap-gapa-sim', filterCapGapaEl, 'Realizada', 'cap_gapa');
    bindQuickFilter('btn-quick-cap-gapa-pend', filterCapGapaEl, 'Pendente', 'cap_gapa');
    bindQuickFilter('btn-quick-diag-sim', filterDiagSafispEl, 'Realizado', 'diag_safisp');
    bindQuickFilter('btn-quick-diag-pend', filterDiagSafispEl, 'Aguardando', 'diag_safisp');
    bindQuickFilter('btn-quick-pp-sim', filterProjetoProdEl, 'realizado', 'projeto_prod');
    bindQuickFilter('btn-quick-pp-verif', filterProjetoProdEl, 'verificacao', 'projeto_prod');
    bindQuickFilter('btn-quick-pp-aguard', filterProjetoProdEl, 'aguardando', 'projeto_prod');

    // =========================================================================
    // 11. SEARCH BAR, COMMUNITY SHORTCUTS & PULSE HIGHLIGHT
    // =========================================================================

    const searchInput = document.getElementById('search-input');
    const searchResults = document.getElementById('search-results');
    const btnClearSearch = document.getElementById('btn-clear-search');

    function populateSearchResults(query) {
        if (!searchResults) return;
        searchResults.innerHTML = '';
        const q = query.toLowerCase().trim();
        if (!q) {
            searchResults.classList.add('hidden');
            if (btnClearSearch) btnClearSearch.classList.add('hidden');
            return;
        }
        if (btnClearSearch) btnClearSearch.classList.remove('hidden');

        const matches = families.filter(f =>
            f.beneficiary.toLowerCase().includes(q) ||
            f.cpf.toLowerCase().includes(q) ||
            f.community.toLowerCase().includes(q)
        ).slice(0, 8);

        if (matches.length === 0) {
            searchResults.innerHTML = `<div class="p-3 text-xs text-slate-500 text-center">Nenhuma família encontrada.</div>`;
            searchResults.classList.remove('hidden');
            return;
        }

        matches.forEach(f => {
            const item = document.createElement('div');
            item.className = "p-2.5 hover:bg-emerald-50/70 cursor-pointer border-b border-slate-100 text-xs flex justify-between items-center gap-2";
            item.innerHTML = `
                <div class="min-w-0">
                    <div class="font-bold text-slate-800 truncate">${escapeHtml(f.beneficiary)}</div>
                    <div class="text-[10px] text-slate-500 truncate">${escapeHtml(COMMUNITY_SHORT[f.community] || f.community)}${SHOW_CPF ? ` &bull; ${escapeHtml(f.cpf)}` : ''}</div>
                </div>
                ${!FULL_ACCESS ? '' : f.hasCoords ? '<span class="text-emerald-700 font-bold text-[10px] shrink-0">No Mapa</span>' : (FULL_ACCESS ? '<span class="text-amber-700 font-bold text-[10px] shrink-0">Sem GPS</span>' : '')}
            `;
            item.addEventListener('click', () => {
                searchResults.classList.add('hidden');
                zoomToFamily(f);
            });
            searchResults.appendChild(item);
        });
        searchResults.classList.remove('hidden');
    }

    function showPulseAt(lat, lng) {
        if (activePulseMarker) {
            map.removeLayer(activePulseMarker);
            activePulseMarker = null;
        }
        const pulseIcon = L.divIcon({
            html: '<div class="pulse-ring-wrapper"><div class="pulse-ring-circle"></div></div>',
            className: 'pulse-ring-container',
            iconSize: [32, 32],
            iconAnchor: [16, 16]
        });
        activePulseMarker = L.marker([lat, lng], { icon: pulseIcon, interactive: false, zIndexOffset: 900 }).addTo(map);
        setTimeout(() => {
            if (activePulseMarker) {
                map.removeLayer(activePulseMarker);
                activePulseMarker = null;
            }
        }, 4200);
    }

    function zoomToFamily(family) {
        if (!family.hasCoords) {
            showToast(FULL_ACCESS ? `${family.beneficiary} está cadastrada no SIG, aguardando coleta GPS.` : `${family.beneficiary} não possui ponto no mapa.`, FULL_ACCESS ? 'warning' : 'info', 4200);
            return;
        }
        if (currentAppView === 'overview') {
            switchAppView('sanear');
        }
        if (!familyMarkersById[family.id]) {
            resetAllFilters(false);
        }

        setTimeout(() => {
            map.flyTo([family.lat, family.lng], 16, { animate: true, duration: 1.2 });
            map.once('moveend', () => {
                const marker = familyMarkersById[family.id];
                if (marker) {
                    if (isClusterEnabled && clusterGroup.hasLayer(marker)) {
                        clusterGroup.zoomToShowLayer(marker, () => {
                            marker.openPopup();
                            showPulseAt(family.lat, family.lng);
                        });
                    } else {
                        marker.openPopup();
                        showPulseAt(family.lat, family.lng);
                    }
                }
            });
        }, 120);
    }

    if (searchInput) searchInput.addEventListener('input', (e) => populateSearchResults(e.target.value));
    if (btnClearSearch) {
        btnClearSearch.addEventListener('click', () => {
            searchInput.value = '';
            searchResults.classList.add('hidden');
            btnClearSearch.classList.add('hidden');
        });
    }
    document.addEventListener('click', (e) => {
        if (searchInput && searchResults && !searchInput.contains(e.target) && !searchResults.contains(e.target)) {
            searchResults.classList.add('hidden');
        }
    });

    // Quick zoom community pills in Buscar & Filtrar tab
    const commCardsList = document.getElementById('communities-cards-list');
    if (commCardsList) {
        COMMUNITIES.forEach(c => {
            const count = families.filter(f => f.community === c.name).length;
            const btn = document.createElement('button');
            btn.className = "w-full p-2 rounded-lg bg-white border border-slate-200 hover:border-emerald-400 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer";
            btn.innerHTML = `
                <span class="flex items-center gap-2 font-bold text-slate-700 truncate">
                    <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background-color:${c.color};"></span>
                    <span class="truncate">${escapeHtml(c.shortName)}</span>
                </span>
                <span class="text-[10px] font-bold text-slate-500 shrink-0">${count} <i class="fa-solid fa-location-crosshairs text-emerald-600 ml-1"></i></span>
            `;
            btn.addEventListener('click', () => {
                map.flyTo([c.lat, c.lng], 13, { duration: 1.2 });
                if (communityMarkersByName[c.name]) {
                    map.once('moveend', () => communityMarkersByName[c.name].marker.openPopup());
                }
            });
            commCardsList.appendChild(btn);
        });
    }

    // =========================================================================
    // 12. DATA TABLE DRAWER & CSV EXPORT
    // =========================================================================

    const tableDrawer = document.getElementById('data-table-drawer');
    const tableBody = document.getElementById('table-families-body');
    const btnOpenTable = document.getElementById('btn-open-table');
    const btnTopbarTable = document.getElementById('btn-topbar-table');
    const btnCloseTable = document.getElementById('btn-close-table');
    const tableSearchInput = document.getElementById('table-search');
    const tableRecordCount = document.getElementById('table-record-count');

    function openTableDrawer(listToShow) {
        if (tableDrawer) {
            tableDrawer.classList.remove('hidden-drawer');
            if (tableSearchInput) tableSearchInput.value = '';
            populateTable(Array.isArray(listToShow) ? listToShow : currentFilteredList);
        }
    }

    function closeTableDrawer() {
        if (tableDrawer) tableDrawer.classList.add('hidden-drawer');
    }

    if (btnOpenTable) btnOpenTable.addEventListener('click', () => openTableDrawer(currentFilteredList));
    if (btnTopbarTable) btnTopbarTable.addEventListener('click', () => openTableDrawer(currentAppView === 'overview' ? families : currentFilteredList));
    if (btnCloseTable) btnCloseTable.addEventListener('click', closeTableDrawer);

    let lastRenderedTableList = families;

    function populateTable(list) {
        if (!tableBody) return;
        lastRenderedTableList = list;
        tableBody.innerHTML = '';

        if (tableRecordCount) {
            const withGps = list.filter(f => f.hasCoords).length;
            tableRecordCount.textContent = FULL_ACCESS ? `Total: ${list.length} famílias listadas (${withGps} com GPS • ${list.length - withGps} pendentes)` : `Total: ${list.length} famílias listadas`;
        }

        const fragment = document.createDocumentFragment();
        list.forEach(f => {
            const tr = document.createElement('tr');
            tr.className = "hover:bg-emerald-50/40 transition-colors border-b border-slate-100 text-xs";

            const badge = (text, cls) => `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${cls}">${escapeHtml(text)}</span>`;
            const modB = f.modeloCodigo === '26' ? badge('Mod. 26', 'bg-cyan-100 text-cyan-800') : badge('Mod. 24', 'bg-slate-100 text-slate-700');
            const tsB = f.statusConstrucao === 'Concluída' ? badge('Concluída', 'bg-cyan-100 text-cyan-800')
                : f.statusConstrucao === 'Em andamento' ? badge('Iniciada', 'bg-amber-100 text-amber-800')
                : badge('Não inic.', 'bg-slate-100 text-slate-500');
            const aguaB = f.capAgua === 'Realizada' ? badge('Sim', 'bg-sky-100 text-sky-800') : badge('Pend.', 'bg-slate-100 text-slate-400');
            const fomB = f.fomento === 'Sim' ? badge('Sim', 'bg-emerald-100 text-emerald-800')
                : f.fomento === 'Aposentado(a)' ? badge(f.fomentoRaw, 'bg-purple-100 text-purple-800')
                : badge('Não', 'bg-rose-100 text-rose-800');
            const gapaB = f.capGapa === 'Realizada' ? badge('Sim', 'bg-indigo-100 text-indigo-800') : badge('Pend.', 'bg-slate-100 text-slate-400');
            const dsB = f.diagSafisp === 'Realizado' ? badge('Sim', 'bg-sky-100 text-sky-800') : badge('Aguard.', 'bg-slate-100 text-slate-400');
            const ppB = f.projetoProdStatus === 'realizado' ? badge('Sim', 'bg-emerald-100 text-emerald-800')
                : f.projetoProdStatus === 'verificacao' ? badge(f.projetoProdLabel, 'bg-amber-100 text-amber-800')
                : badge('Aguard.', 'bg-slate-100 text-slate-400');

            const actionBtn = f.hasCoords
                ? `<button class="btn-table-zoom px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-700 font-bold text-[10px] cursor-pointer"><i class="fa-solid fa-eye mr-1"></i>Ver</button>`
                : (FULL_ACCESS ? `<span class="text-[10px] text-slate-400">Sem GPS</span>` : `<span class="text-[10px] text-slate-400">—</span>`);

            tr.innerHTML = `
                <td class="py-2 px-3 font-bold text-slate-400">#${f.index}</td>
                <td class="py-2 px-3 font-bold text-slate-800">${escapeHtml(f.beneficiary)}</td>
                ${SHOW_CPF ? `<td class="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">${escapeHtml(f.cpf)}</td>` : ''}
                <td class="py-2 px-3 text-slate-700">${escapeHtml(COMMUNITY_SHORT[f.community] || f.community)}</td>
                <td class="py-2 px-3 whitespace-nowrap">${modB}</td>
                <td class="py-2 px-3 whitespace-nowrap">${tsB}</td>
                <td class="py-2 px-3 whitespace-nowrap">${aguaB}</td>
                <td class="py-2 px-3 whitespace-nowrap">${fomB}</td>
                <td class="py-2 px-3 whitespace-nowrap">${gapaB}</td>
                <td class="py-2 px-3 whitespace-nowrap">${dsB}</td>
                <td class="py-2 px-3 whitespace-nowrap">${ppB}</td>
                <td class="py-2 px-3 text-center whitespace-nowrap">${actionBtn}</td>
            `;

            const btn = tr.querySelector('.btn-table-zoom');
            if (btn) {
                btn.addEventListener('click', () => {
                    closeTableDrawer();
                    zoomToFamily(f);
                });
            }
            fragment.appendChild(tr);
        });
        tableBody.appendChild(fragment);
    }

    if (tableSearchInput) {
        tableSearchInput.addEventListener('input', (e) => {
            const q = e.target.value.toLowerCase().trim();
            const baseList = currentAppView === 'overview' ? families : currentFilteredList;
            const filtered = baseList.filter(f =>
                f.beneficiary.toLowerCase().includes(q) ||
                f.cpf.toLowerCase().includes(q) ||
                f.community.toLowerCase().includes(q) ||
                f.fomentoRaw.toLowerCase().includes(q) ||
                f.diagnosticDesc.toLowerCase().includes(q)
            );
            populateTable(filtered);
        });
    }

    const btnExportCSV = document.getElementById('btn-export-csv');
    if (btnExportCSV) {
        btnExportCSV.addEventListener('click', () => {
            const exportList = lastRenderedTableList.length > 0 ? lastRenderedTableList : families;
            let csv = "\uFEFFID;Beneficiário;" + (SHOW_CPF ? "CPF;" : "") + "Comunidade;Data Cadastro SIG;Modelo TS's;Construção TS's;Cap. Água e Saúde Ambiental;Fomento SAFISP;Cap. GAPA;Diagnóstico SAFISP (1ª Visita);Projeto Produtivo (2ª Visita);Atividade Produtiva;Latitude;Longitude\n";
            exportList.forEach(f => {
                csv += [
                    f.index,
                    `"${f.beneficiary.replace(/"/g, '""')}"`,
                    ...(SHOW_CPF ? [`"${f.cpf}"`] : []),
                    `"${f.community.replace(/"/g, '""')}"`,
                    `"${f.cadastroDate}"`,
                    `"${f.modelo.replace(/"/g, '""')}"`,
                    `"${f.statusConstrucao}"`,
                    `"${f.capAguaLabel}"`,
                    `"${f.fomentoRaw}"`,
                    `"${f.capGapaLabel}"`,
                    `"${f.diagSafisp}"`,
                    `"${f.projetoProdLabel}"`,
                    `"${f.diagnosticDesc.replace(/"/g, '""')}"`,
                    f.lat !== null ? f.lat : "",
                    f.lng !== null ? f.lng : ""
                ].join(';') + "\n";
            });
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `sanear_amazonia_${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast(`CSV exportado (${exportList.length} famílias)!`, 'success');
        });
    }

    // =========================================================================
    // 13. MEASURE TOOL, SIDEBAR TOGGLE & TABS
    // =========================================================================

    let isMeasuring = false;
    let measurePoints = [];
    let measureMarkers = [];
    let measureLineLayer = null;
    const measureMarkerLayer = L.layerGroup();
    const btnMeasure = document.getElementById('btn-measure');
    const measureBanner = document.getElementById('measure-banner');
    const measureOutput = document.getElementById('measure-output');
    const btnUndoMeasure = document.getElementById('btn-undo-measure');
    const btnClearMeasure = document.getElementById('btn-clear-measure');

    function updateMeasureDisplay() {
        let totalKm = 0;
        for (let i = 0; i < measurePoints.length - 1; i++) {
            totalKm += measurePoints[i].distanceTo(measurePoints[i + 1]) / 1000;
        }
        if (measureOutput) measureOutput.textContent = totalKm >= 1 ? `${totalKm.toFixed(2)} km` : `${Math.round(totalKm * 1000)} m`;
    }

    function stopMeasuring() {
        isMeasuring = false;
        if (btnMeasure) btnMeasure.classList.remove('active');
        if (measureBanner) measureBanner.classList.add('hidden');
        map.getContainer().style.cursor = '';
        // Devolve a interatividade das camadas (popups, clusters) e o zoom por duplo clique
        map.getContainer().classList.remove('is-measuring');
        map.doubleClickZoom.enable();
        if (measureLineLayer) { map.removeLayer(measureLineLayer); measureLineLayer = null; }
        measureMarkerLayer.clearLayers();
        measurePoints = [];
        measureMarkers = [];
    }

    if (btnMeasure) {
        btnMeasure.addEventListener('click', () => {
            if (!isMeasuring) {
                isMeasuring = true;
                btnMeasure.classList.add('active');
                if (measureBanner) measureBanner.classList.remove('hidden');
                map.getContainer().style.cursor = 'crosshair';
                // Polígonos (Porto de Moz, Resex), rios e pontos abrem popup e "seguram" o clique,
                // impedindo que ele chegue ao mapa. Durante a medição eles deixam de receber cliques.
                map.closePopup();
                map.getContainer().classList.add('is-measuring');
                map.doubleClickZoom.disable();
                measurePoints = [];
                measureMarkers = [];
                measureMarkerLayer.addTo(map);
                measureLineLayer = L.polyline([], { color: '#fad400', weight: 3.5, dashArray: '6, 8', interactive: false }).addTo(map);
                updateMeasureDisplay();
                showToast('Régua ativa: clique no mapa para marcar os pontos. Esc encerra.', 'info', 3200);
            } else {
                stopMeasuring();
            }
        });
    }
    if (btnClearMeasure) btnClearMeasure.addEventListener('click', stopMeasuring);
    if (btnUndoMeasure) {
        btnUndoMeasure.addEventListener('click', () => {
            if (!isMeasuring || measurePoints.length === 0) return;
            measurePoints.pop();
            const m = measureMarkers.pop();
            if (m) measureMarkerLayer.removeLayer(m);
            if (measureLineLayer) measureLineLayer.setLatLngs(measurePoints);
            updateMeasureDisplay();
        });
    }

    map.on('click', (e) => {
        if (!isMeasuring) return;
        measurePoints.push(e.latlng);
        if (measureLineLayer) measureLineLayer.setLatLngs(measurePoints);
        const pt = L.circleMarker(e.latlng, { radius: 5, fillColor: '#fad400', color: '#1659a6', weight: 2, fillOpacity: 1, interactive: false });
        measureMarkerLayer.addLayer(pt);
        measureMarkers.push(pt);
        updateMeasureDisplay();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isMeasuring) stopMeasuring();
    });

    const toggleSidebarBtn = document.getElementById('toggle-sidebar');
    const mapContainer = document.getElementById('map-container');
    if (toggleSidebarBtn && sidebar && mapContainer) {
        toggleSidebarBtn.addEventListener('click', () => {
            const isHidden = sidebar.classList.toggle('hidden-sidebar');
            mapContainer.classList.toggle('sidebar-collapsed', isHidden);
            toggleSidebarBtn.innerHTML = isHidden ? '<i class="fa-solid fa-bars text-xs"></i>' : '<i class="fa-solid fa-chevron-left text-xs"></i>';
            setTimeout(() => map.invalidateSize(), 320);
        });
    }

    const btnResetView = document.getElementById('btn-reset-view');
    if (btnResetView) {
        btnResetView.addEventListener('click', () => {
            const markers = Object.values(familyMarkersById);
            if (markers.length > 0) map.flyToBounds(L.featureGroup(markers).getBounds(), { padding: [50, 50], duration: 1.2 });
            else map.flyTo([-2.01, -52.38], 10, { duration: 1.2 });
        });
    }

    const btnFullscreen = document.getElementById('btn-fullscreen');
    if (btnFullscreen) {
        btnFullscreen.addEventListener('click', () => {
            if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen().catch(() => {});
                btnFullscreen.innerHTML = '<i class="fa-solid fa-compress text-xs"></i>';
            } else if (document.exitFullscreen) {
                document.exitFullscreen();
                btnFullscreen.innerHTML = '<i class="fa-solid fa-maximize text-xs"></i>';
            }
        });
    }

    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.getAttribute('data-tab');
            tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            tabPanes.forEach(p => p.classList.add('hidden'));
            const pane = document.getElementById(`tab-content-${target}`);
            if (pane) pane.classList.remove('hidden');
        });
    });

    // Initialize sidebar stats & table silently while starting on Overview Dashboard
    updateSidebarStats(families);
    populateTable(families);
});
