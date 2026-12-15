'use strict';
// MiniShop - tüm sayfalar bu dosyayı kullanır.
const SEPET_KEY = 'minishop_sepet_v2';
const TEMA_KEY = 'minishop_tema';
const TASLAK_KEY = 'minishop_taslak';
const SIPARIS_KEY = 'minishop_son_siparis';   // sessionStorage: onay ekranı için
const KARGO_UCRETI = 49.9;
const UCRETSIZ_LIMIT = 1000;
let urunler = [];   // data.json'dan gelen ürün dizisi
let zamanlayici;

const $ = (id) => document.getElementById(id);
const oku = (k, varsayilan) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? varsayilan; }
  catch { return varsayilan; }
};
const yaz = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const tl = (n) => n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' });
const sepet = () => oku(SEPET_KEY, {});   // { urunId: adet }
const sepetAnahtari = (id, secim = '') =>
    `${id}::${secim || 'standart'}`;
function bildir(mesaj, hata = false) {
  const d = $('durum');
  if (!d) return;
  d.className = hata ? 'msg err' : 'msg';
  d.textContent = mesaj;   // textContent: kullanıcı girdisi HTML olarak yorumlanmaz
  clearTimeout(zamanlayici);
  if (!hata) zamanlayici = setTimeout(() => { d.textContent = ''; }, 2500);
}

function sayaciGuncelle() {
    const s = sepet();
    let toplam = 0;

    for (const item of Object.values(s)) {
        toplam += Number(item.adet) || 0;
    }

    $('cart-count').textContent = toplam;
}
// Fetch API + JSON + hata yönetimi
async function urunleriYukle() {
  try {
    const yanit = await fetch('data.json');
    if (!yanit.ok) throw new Error('HTTP ' + yanit.status);
    urunler = await yanit.json();
    return true;
  } catch (hata) {
    console.warn('Veri yüklenemedi:', hata);
    bildir('Ürünler yüklenemedi. Siteyi Live Server veya GitHub Pages ile açıp sayfayı yenileyin.', true);
    return false;
  }
}

const kart = (u) => {
    const secenekler = Array.isArray(u.secenekler)
        ? u.secenekler
        : [];

    const etiketSiniflari = {
        yeni: 'badge-new',
        indirim: 'badge-sale',
        'cok-satan': 'badge-popular'
    };

    const etiketHTML = u.etiket
        ? `<span class="product-badge ${etiketSiniflari[u.etiketTipi] || 'badge-default'}">
                ${u.etiket}
           </span>`
        : '';

    const secenekHTML = secenekler.length
        ? `
            <label class="variant-label" for="secenek-${u.id}">
                ${u.varyantTuru || 'Seçenek'} seçin
            </label>

            <select
                class="variant-select"
                id="secenek-${u.id}"
                data-variant
            >
                <option value="">
                    ${u.varyantTuru || 'Seçenek'} seçiniz
                </option>

                ${secenekler.map((secenek) =>
                    `<option value="${secenek}">${secenek}</option>`
                ).join('')}
            </select>
        `
        : '';

    return `
        <article class="card">

            <div class="card-meta">
                ${etiketHTML}
                <span class="tag">${u.kategori}</span>
            </div>

            <img
                src="images/${u.id}.jpeg"
                alt="${u.ad} ürün görseli"
                loading="lazy"
            >

            <h3>${u.ad}</h3>

            <p>${u.aciklama}</p>

            <span class="price">${tl(u.fiyat)}</span>

            ${secenekHTML}

            <button
                class="btn"
                type="button"
                data-ekle="${u.id}"
            >
                Sepete ekle
            </button>

        </article>
    `;
};
function sepeteEkle(id, secim = '') {
    const s = sepet();
    const anahtar = sepetAnahtari(id, secim);

    if (!s[anahtar]) {
        s[anahtar] = {
            id: String(id),
            secim: secim,
            adet: 0
        };
    }

    s[anahtar].adet++;

    yaz(SEPET_KEY, s);
    sayaciGuncelle();

    bildir('Ürün sepete eklendi.');
}

// Ürünler sayfası: arama, kategori filtresi, sıralama
function katalogKur() {
  const kategoriler = [...new Set(urunler.map((u) => u.kategori))];
  for (const k of kategoriler) $('kat').add(new Option(k, k));
  const istenen = new URLSearchParams(location.search).get('k');
  if (kategoriler.includes(istenen)) $('kat').value = istenen;

  function listele() {
    const q = $('ara').value.trim().toLowerCase();
    const k = $('kat').value;
    const liste = urunler.filter((u) =>
      u.ad.toLowerCase().includes(q) && (k === 'hepsi' || u.kategori === k));
    if ($('sirala').value === 'artan') liste.sort((a, b) => a.fiyat - b.fiyat);
    if ($('sirala').value === 'azalan') liste.sort((a, b) => b.fiyat - a.fiyat);
    $('urun-grid').innerHTML = liste.length ? liste.map(kart).join('') : '<p class="msg">Aradığınız ürün bulunamadı.</p>';
    $('sayi').textContent = liste.length + ' ürün listeleniyor';
  }
  ['ara', 'kat', 'sirala'].forEach((id) => $(id).addEventListener('input', listele));
  listele();
}

// Sepet sayfası
// Sepetin o anki satırları ve tutarları (sipariş özeti için)
function siparisOzeti() {
  const satirlar = [];
  let ara = 0;
  for (const item of Object.values(sepet())) {
    const u = urunler.find((x) => String(x.id) === String(item.id));
    const adet = Number(item.adet) || 0;
    if (!u || adet <= 0) continue;
    const secim = (u.secenekler || []).includes(item.secim) ? item.secim : '';
    ara += u.fiyat * adet;
    satirlar.push({ ad: u.ad, secim, tur: u.varyantTuru || 'Seçenek', adet, tutar: u.fiyat * adet });
  }
  const kargo = ara === 0 || ara >= UCRETSIZ_LIMIT ? 0 : KARGO_UCRETI;
  return { satirlar, ara, kargo, toplam: ara + kargo };
}

const sonSiparis = () => {
  try {
    const s = JSON.parse(sessionStorage.getItem(SIPARIS_KEY));
    return s && Array.isArray(s.satirlar) ? s : null;
  } catch { return null; }
};

// Sipariş onay ekranı (kullanıcı verisi yalnızca textContent ile yazılır)
function onayCiz(s) {
  $('onay-mesaj').textContent = 'Teşekkürler ' + s.ad + ', siparişiniz başarıyla alındı.';
  $('onay-no').textContent = s.no;
  $('onay-adres').textContent = s.adres;
  $('onay-toplam').textContent = tl(s.toplam) + (s.kargo === 0 ? ' (kargo ücretsiz)' : ' (kargo dahil)');
  $('onay-liste').replaceChildren(...s.satirlar.map((x) => {
    const li = document.createElement('li');
    li.textContent = x.adet + ' × ' + x.ad + (x.secim ? ' (' + x.tur + ': ' + x.secim + ')' : '') + ' – ' + tl(x.tutar);
    return li;
  }));
}

function sepetCiz() {
    const s = sepet();

    let ara = 0;
    let html = '';

    for (const item of Object.values(s)) {
        const u = urunler.find(
            (urun) => String(urun.id) === String(item.id)
        );

        const adet = Number(item.adet) || 0;

        if (!u || adet <= 0) continue;

        ara += u.fiyat * adet;

        const secim = (u.secenekler || []).includes(item.secim) ? item.secim : '';
        const secimHTML = secim
            ? `<small class="cart-variant">
                    ${u.varyantTuru || 'Seçenek'}: ${secim}
               </small>`
            : '';

        const anahtar = encodeURIComponent(
            sepetAnahtari(item.id, item.secim)
        );

        html += `
            <tr>
                <td>
                    ${u.ad}
                    ${secimHTML}
                </td>

                <td>${tl(u.fiyat)}</td>

                <td>
                    <button
                        class="btn alt"
                        type="button"
                        data-islem="-"
                        data-key="${anahtar}"
                        aria-label="${u.ad} adedini azalt"
                    >−</button>

                    ${adet}

                    <button
                        class="btn alt"
                        type="button"
                        data-islem="+"
                        data-key="${anahtar}"
                        aria-label="${u.ad} adedini artır"
                    >+</button>
                </td>

                <td>${tl(u.fiyat * adet)}</td>

                <td>
                    <button
                        class="btn alt"
                        type="button"
                        data-islem="x"
                        data-key="${anahtar}"
                        aria-label="${u.ad} ürününü sepetten sil"
                    >Sil</button>
                </td>
            </tr>
        `;
    }

    $('sepet-govde').innerHTML = html;

    const bos = html === '';
    const siparis = sonSiparis();

    $('cartwrap').hidden = bos;
    $('bos-sepet').hidden = !bos || !!siparis;
    $('siparis-onay').hidden = !(bos && siparis);
    $('sepet-baslik').textContent = bos && siparis ? 'Sipariş onayı' : 'Sepetim';
    if (bos && siparis) onayCiz(siparis);

    const kargo =
        ara === 0 || ara >= UCRETSIZ_LIMIT
            ? 0
            : KARGO_UCRETI;

    $('ara-toplam').textContent = tl(ara);

    $('kargo').textContent =
        kargo === 0 ? 'Ücretsiz' : tl(kargo);

    $('genel').textContent = tl(ara + kargo);
}

// Form doğrulama kuralları: geçerliyse true, değilse hata mesajı döner
const kurallar = {
  ad: (v) => v.trim().length >= 3 || 'Ad soyad en az 3 karakter olmalı.',
  eposta: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || 'Geçerli bir e-posta adresi girin.',
  telefon: (v) => /^0?5\d{9}$/.test(v.replace(/\s/g, '')) || 'Telefonu 05XXXXXXXXX biçiminde girin.',
  adres: (v) => v.trim().length >= 10 || 'Adres en az 10 karakter olmalı.'
};

function sepetKur() {
  sepetCiz();
  const form = $('siparis');
  const taslak = oku(TASLAK_KEY, {});   // form taslağını Local Storage'dan geri yükle
  for (const alan in kurallar) form.elements[alan].value = taslak[alan] || '';

  form.addEventListener('input', () => {
    const veri = {};
    for (const alan in kurallar) veri[alan] = form.elements[alan].value;
    yaz(TASLAK_KEY, veri);
  });

  $('sepet-govde').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-islem]');

    if (!b) return;

    const s = sepet();

    const anahtar = decodeURIComponent(b.dataset.key);
    const item = s[anahtar];

    if (!item) return;

    const islem = b.dataset.islem;

    if (islem === '+') {
        item.adet++;
    }

    if (islem === '-') {
        item.adet--;
    }

    if (islem === 'x' || item.adet <= 0) {
        delete s[anahtar];
    }

    yaz(SEPET_KEY, s);

    sayaciGuncelle();
    sepetCiz();
});

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    let gecerli = true;
    for (const alan in kurallar) {
      const sonuc = kurallar[alan](form.elements[alan].value);
      $('e-' + alan).textContent = sonuc === true ? '' : sonuc;
      if (sonuc !== true) gecerli = false;
    }
    if (!gecerli) return;
    if (Object.keys(sepet()).length === 0) return bildir('Sepetiniz boş. Önce ürün ekleyin.', true);
    const siparis = {
      no: 'MS-' + Math.floor(100000 + Math.random() * 900000),
      ad: form.elements.ad.value.trim(),
      adres: form.elements.adres.value.trim(),
      ...siparisOzeti()
    };
    sessionStorage.setItem(SIPARIS_KEY, JSON.stringify(siparis));
    localStorage.removeItem(SEPET_KEY);
    localStorage.removeItem(TASLAK_KEY);
    form.reset();
    sayaciGuncelle();
    sepetCiz();
    window.scrollTo(0, 0);
    $('siparis-onay').focus();
  });
}

async function basla() {
  document.documentElement.dataset.theme = oku(TEMA_KEY, 'light');
  $('tema').addEventListener('click', () => {
    const yeni = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = yeni;
    yaz(TEMA_KEY, yeni);
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ekle]');

    if (!b) return;

    const kartElemani = b.closest('.card');
    const secenekAlani = kartElemani.querySelector('[data-variant]');

    const secim = secenekAlani
        ? secenekAlani.value
        : '';

    if (secenekAlani && !secim) {
        bildir('Lütfen beden veya ayakkabı numarası seçin.', true);
        secenekAlani.focus();
        return;
    }

    sepeteEkle(b.dataset.ekle, secim);
});
  sayaciGuncelle();
  if (!$('sepet-govde')) sessionStorage.removeItem(SIPARIS_KEY);   // başka sayfaya geçilince onay temizlenir
  if (!(await urunleriYukle())) return;
  if ($('vitrin')) $('vitrin').innerHTML = urunler.slice(0, 3).map(kart).join('');
  if ($('urun-grid')) katalogKur();
  if ($('sepet-govde')) sepetKur();
}
basla();
