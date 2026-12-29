#!/usr/bin/env python3
"""Bygger beatnivo.com. Priser och kontakt ändras i innehall.json."""
import json, os, html
ROT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = json.load(open(os.path.join(ROT, '_src', 'innehall.json'), encoding='utf-8'))
BAS, V, DATUM = 'https://beatnivo.com', '38', '2026-12-29'
MAIL = D['epost']; TEL = f'<a href="tel:{D["telefon_lank"]}">{D["telefon"]}</a>'; SP = D['service_pris'].replace(' ', '&nbsp;'); P = D['paket']
nb = lambda s: s.replace(' ', '&nbsp;')
pris = {p['namn']: nb(p['pris']) for p in P}
MOMS = f' {D["moms"]}' if D['moms'] else ''
NAV = [('/hemsida-smaforetag/', 'Hemsidor'), ('/webbshop-bokning/', 'Butik och bokning'), ('/hemsideservice/', 'Hemsideservice'), ('/hemsideservice/#kundapp', 'Appen'), ('/priser/', 'Priser'), ('/jobb/', 'Våra jobb'), ('/om/', 'Om oss')]
CTA = '<a class="btn" href="/kontakt/">Få en kostnadsfri offert</a>'

def bild(namn, alt, w, h, sma, sizes, cls='', lazy=True):
    l = ' loading="lazy"' if lazy else ' fetchpriority="high"'
    return f'<img{f" class={chr(34)}{cls}{chr(34)}" if cls else ""} src="/bild/{namn}-{w}.webp" srcset="/bild/{namn}-{sma}.webp {sma}w, /bild/{namn}-{w}.webp {w}w" sizes="{sizes}" width="{w}" height="{h}" alt="{alt}"{l}>'
DATOR = lambda s, lazy=True: bild('nexgen-start', 'Startsidan för nexgenmediq.com på en dator', 1345, 840, 720, s, '', lazy)
MOBIL = lambda lazy=True: bild('nexgen-mobil', 'Samma startsida i en mobil', 485, 955, 260, '190px', 'mobil', lazy)

FAQ = [
 ('Vad kostar en hemsida?', f'En enkel hemsida kostar från {pris["Start"]}, en företagssida med flera undersidor från {pris["Företag"]} och en sida med butik eller bokning från {pris["Premium"]}. Du får det exakta priset i en offert innan vi börjar.'),
 ('Vem äger min domän?', 'Det gör du. Domänen registreras i ditt företags namn, och du betalar bara det den kostar. Har du redan en domän använder vi den.'),
 ('Vem äger min hemsida?', 'Du äger texter, bilder och design som gjorts för din sida när den är betald. Hur du får ut sidan om du vill flytta den skriver vi i offerten, så vet du vad som gäller innan du tackar ja.'),
 ('Vad händer om jag avslutar samarbetet?', 'Domänen är din och följer med dig. Uppsägningstiden för hemsideservice är en månad, utan bindningstid. Vad som händer med själva sidan står i offerten.'),
 ('Ingår webbhotell?', 'Med hemsideservice ser vi till att sidan ligger uppe. Vill du sköta sidan själv berättar vi i offerten vad webbhotell kostar.'),
 ('Hur fungerar ändringar?', f'Säg vad du vill ändra, så gör vi det. Med hemsideservice för {SP} i månaden får du ändra texter, bilder, priser och öppettider hur ofta du vill. Nya sidor och nya funktioner får du ett pris på först. I kundappen ber du om ändringar och godkänner dem. Du kan också ringa eller mejla.'),
 (f'Varför kostar servicen bara {SP}?', 'Priset gäller drift och ändringar av det som redan finns på sidan. Nya undersidor, nya funktioner och ny design ingår inte. Dem får du ett pris på innan vi börjar.'),
 ('Hur lång tid tar det?', 'En enkel sida tar 1–2 veckor från att vi fått bilder och uppgifter från dig. Större sidor tar längre, och tidsplanen står i offerten.'),
 ('Kan jag få hjälp med SEO?', 'Ja. Vi gör grunderna på alla sidor vi bygger: tydliga titlar, beskrivningar, rubriker och snabba bilder. Ingen kan lova en viss plats på Google, och det gör inte vi heller.'),
 ('Vad händer om jag vill bygga ut hemsidan?', 'Du kan börja litet och lägga till undersidor, bokning eller butik senare. Du får ett pris innan vi gör något.'),
 ('Kan jag inte bygga hemsidan själv med AI?', 'Jo, och har du tid kan det räcka. AI ger dig ett första utkast på en stund. Sedan ska texterna stämma, bilderna vara dina egna, domänen kopplas, Google hitta sidan och någon ändra den när något är nytt. Det är den delen vi tar hand om.'),
 ('Måste jag skriva texterna själv?', 'Nej. Berätta hur ni jobbar så skriver vi ett förslag. Du läser och godkänner innan något publiceras.'),
 ('Kan ni göra om hemsidan jag redan har?', 'Ja. Skicka adressen så säger vi vad som går att behålla och vad som bör göras om.'),
 ('Hur skyddar ni min hemsida?', f'I hemsideservice för {SP} i månaden ingår säker anslutning, säkerhetskopior, säkerhetsuppdateringar och hjälp att få upp sidan igen om något händer. Ingen kan lova att en hemsida aldrig drabbas, men vi gör den säkrare och lättare att återställa.'),
]
START_FAQ = ['Vem äger min domän?', 'Hur fungerar ändringar?', 'Varför kostar servicen bara ' + SP + '?', 'Kan jag inte bygga hemsidan själv med AI?', 'Kan ni göra om hemsidan jag redan har?']
def faq(lista): return '<div class="faq">' + ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in lista) + '</div>'

def paket(niva='h3', kort=False):
    ut = ''
    u = 'h4' if niva == 'h3' else 'h3'
    for p in P:
        li = lambda x: ''.join(f'<li>{i}</li>' for i in x)
        ut += f'''<article class="paket"><{niva}>{p["namn"]}</{niva}><p class="pris"><small>från</small> {nb(p["pris"])} <small>{D["moms"]}</small></p><p>{p["for"]}</p>
<{u}>Det här ingår</{u}><ul class="ja">{li(p["ingar"])}</ul>{"" if kort else f"""<{u}>Kostar extra</{u}><ul class="plus">{li(p["extra"])}</ul>"""}
<a class="btn btn--linje" href="/kontakt/?typ={p["namn"]}">Fråga om {p["namn"]}</a></article>'''
    return f'<div class="paketrad">{ut}</div>'

STEG = '''<ol class="steg"><li><h3>Du berättar om ditt företag</h3><p>Vad ni gör, vilka kunderna är och vad du vill att sidan ska leda till.</p></li>
<li><h3>Vi skapar din hemsida</h3><p>Du får en offert först. När du sagt ja bygger vi ett utkast med text och bild.</p></li>
<li><h3>Du granskar och godkänner</h3><p>Du får en länk, tittar i lugn och ro och säger vad som ska ändras.</p></li>
<li><h3>Vi publicerar och hjälper dig vidare</h3><p>Vi kopplar domänen, och sedan kan vi sköta sidan åt dig.</p></li></ol>'''

SERVICE = f'''<div class="tva"><div><h3>Det här ingår</h3><ul class="ja"><li>Sidan hålls igång och domänen förnyas i tid</li><li>Uppgraderingar, så att den fungerar i nya mobiler och webbläsare</li><li>Obegränsat med ändringar av texter, bilder, priser och öppettider</li><li>Säker anslutning, säkerhetskopior och säkerhetsuppdateringar</li><li>En kontaktväg: du säger till, vi gör</li></ul></div>
<div><h3>Det här får du ett pris på först</h3><ul class="plus"><li>Nya undersidor</li><li>Nya funktioner, som bokning eller butik</li><li>En helt ny design</li><li>Domänens årsavgift, till självkostnad</li></ul></div></div>'''

CITAT = '<figure class="citat"><blockquote>”Enkelt, billigt och väldigt snabb responstid!”</blockquote><figcaption>NexGen MediQ</figcaption></figure>'

def tele(n, alt, rub, txt): return f'<li><div class="tele"><img src="/bild/app-{n}-v2-640.webp" srcset="/bild/app-{n}-v2-320.webp 320w, /bild/app-{n}-v2-640.webp 640w" sizes="(min-width:900px) 300px, 70vw" width="640" height="1313" alt="{alt}" loading="lazy" decoding="async"></div><h3>{rub}</h3><p>{txt}</p></li>'
APP = f'''<section class="appen" id="kundapp"><div class="appen__topp"><div><h2>Ha koll på hemsidan i mobilen</h2><p>Som kund får du en egen app. Den ingår i hemsideservice för {SP} i månaden.</p></div><p class="knappar"><a class="btn btn--mork" href="/app/demo/">Prova appen</a><a class="btn btn--tyst" href="/app/">Logga in</a></p></div>
<ul class="telefoner" tabindex="0" aria-label="Bilder från appen">{tele("hem", "Appens startsida: 184 besök på sju dagar, ett stapeldiagram och två förslag som väntar", "Se vad som händer", "Hur många som besöker sidan, vad de tittar på och hur många som trycker på Ring.")}{tele("godkann", "Ett förslag på nya öppettider med knapparna Godkänn och Ändra mer", "Säg ja först", "Du ser hur det står nu och hur det blir. Inget publiceras förrän du har godkänt.")}{tele("be", "Formulär där kunden skriver vad som ska ändras", "Be om en ändring", "Skriv som du pratar. Sedan ser du när vi jobbar med det och när det är klart.")}{tele("chatt", "Chatten i appen med ett meddelande från kunden och ett svar, och ett fält för att skicka bilder", "Skriv till oss", "Fråga när något är oklart, och skicka bilder direkt i chatten. Svaren hamnar på samma ställe som ändringarna.")}</ul>
<p class="liten">Bilderna visar ett påhittat företag.</p></section>'''
FORM = f'''<form id="offert" class="form" novalidate>
<p class="falt"><label for="f-namn">Namn</label><input id="f-namn" name="namn" type="text" autocomplete="name" required></p>
<p class="falt"><label for="f-foretag">Företag</label><input id="f-foretag" name="foretag" type="text" autocomplete="organization" required></p>
<p class="falt"><label for="f-epost">E-post</label><input id="f-epost" name="epost" type="email" autocomplete="email" required></p>
<p class="falt"><label for="f-typ">Typ av hemsida</label><select id="f-typ" name="typ"><option>Vet inte än</option><option value="Start">Start: en enkel sida</option><option value="Företag">Företag: flera undersidor</option><option value="Premium">Premium: butik eller bokning</option><option>Göra om min nuvarande sida</option><option>Hemsideservice</option></select></p>
<p class="falt bred"><label for="f-behov">Vad behöver du?</label><textarea id="f-behov" name="behov" rows="4" required></textarea></p>
<p class="falt bred"><label for="f-budget">Budget (frivilligt)</label><select id="f-budget" name="budget"><option value="">Vill inte ange</option><option>Under 3 000 kr</option><option>3 000–6 000 kr</option><option>6 000–10 000 kr</option><option>Över 10 000 kr</option></select></p>
<p class="webb" aria-hidden="true"><label for="f-webb">Lämna tomt</label><input id="f-webb" name="webb" type="text" tabindex="-1" autocomplete="off"></p>
<p id="fel" class="fel bred" role="alert"></p>
<p class="bred"><button class="btn" type="submit">Skicka förfrågan</button></p>
<p class="bred liten">Vi använder uppgifterna för att svara dig. Läs om hur vi hanterar <a href="/integritet/">dina uppgifter</a>.</p>
</form>
<div id="tack" class="klart" tabindex="-1" hidden><h3>Tack, din förfrågan är skickad</h3><p id="tack-text"></p></div>
<div id="klart" class="klart" tabindex="-1" hidden><h3>Det gick inte att skicka härifrån</h3><p>Texten är kvar. Skicka den som ett vanligt mejl till {MAIL} i stället, eller ring {TEL}.</p>
<p class="knappar"><a class="btn" id="k-mejl" href="mailto:{MAIL}">Öppna i mejlappen</a><a class="btn btn--linje" id="k-gmail" href="https://mail.google.com/" target="_blank" rel="noopener">Öppna i Gmail</a><button class="btn btn--linje" id="k-kopiera" type="button">Kopiera texten</button></p>
<p id="k-status" role="status"></p><textarea id="k-text" rows="9" readonly aria-label="Din förfrågan"></textarea><p><button class="lank" id="k-andra" type="button">Ändra uppgifterna</button></p></div>
<noscript><p>Formuläret behöver JavaScript. Mejla oss gärna direkt på {MAIL}.</p></noscript>'''

def slut(rubrik='Redo att ge ditt företag en professionell hemsida?', text='Berätta om ditt företag så hjälper vi dig hitta rätt lösning.'):
    return f'<section class="band slut"><div><h2>{rubrik}</h2><p>{text}</p></div><p class="knappar"><a class="btn btn--vit" href="/kontakt/">Få en kostnadsfri offert</a>{TEL}</p></section>'

ORG = {"@type": "Organization", "@id": BAS + "/#org", "name": "Beatnivo", "url": BAS + "/", "logo": BAS + "/apple-touch-icon.png", "email": MAIL, "description": "Bygger hemsidor åt företag och sköter dem efteråt.", "knowsLanguage": "sv", "knowsAbout": ["Hemsidor för företag", "Webbshop", "Bokning på hemsida", "Underhåll av hemsida"], "contactPoint": {"@type": "ContactPoint", "contactType": "sales", "email": MAIL, "telephone": D["telefon_lank"], "availableLanguage": "sv"}}
def tjanst(namn, url, belopp, besk, manad=False):
    o = {"@type": "Offer", "priceCurrency": "SEK", "url": BAS + url}
    o["priceSpecification"] = {"@type": "UnitPriceSpecification", "priceCurrency": "SEK", **({"price": belopp, "unitCode": "MON"} if manad else {"minPrice": belopp})}
    return {"@type": "Service", "name": namn, "description": besk, "url": BAS + url, "provider": {"@id": BAS + "/#org"}, "offers": o}

SIDOR = []
def sida(url, titel, besk, kropp, data=(), krumma=None, index=True):
    graf = [ORG] + list(data)
    kr = ''
    if krumma:
        kr = f'<nav class="krumma" aria-label="Du är här"><a href="/">Start</a> <span aria-hidden="true">/</span> <span aria-current="page">{krumma}</span></nav>'
        graf.append({"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": 1, "name": "Start", "item": BAS + "/"}, {"@type": "ListItem", "position": 2, "name": krumma, "item": BAS + url}]})
    meny = ''.join(f'<a href="{u}"{" aria-current=page" if u == url else ""}>{n}</a>' for u, n in NAV)
    ld = json.dumps({"@context": "https://schema.org", "@graph": graf}, ensure_ascii=False).replace('&nbsp;', ' ').replace('<', '\\u003c')
    kan = f'<link rel="canonical" href="{BAS}{url}">' if index else '<meta name="robots" content="noindex">'
    rak = '<script src="/r.js?v=2" data-sajt="cf82b3cc7401" defer></script>' if index else ''  # felsidan räknas inte
    ut = f'''<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{titel}</title>
<meta name="description" content="{besk}">
{kan}
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://beatnivo.goatcounter.com; font-src 'self'; connect-src 'self' https://rozbthuxamlavjucnsgo.supabase.co; base-uri 'self'; form-action 'self' mailto:; object-src 'none'">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="google-site-verification" content="P0aM6BPxCFjYYFRwajXd-kGpp4drbxarkY2BVRKE2cg">
<meta name="theme-color" content="#ffffff">
<meta property="og:site_name" content="Beatnivo"><meta property="og:type" content="website"><meta property="og:locale" content="sv_SE">
<meta property="og:title" content="{titel}"><meta property="og:description" content="{besk}"><meta property="og:url" content="{BAS}{url}"><meta property="og:image" content="{BAS}/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/assets/geologica.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/onest.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v={V}">
<script src="/assets/site.js?v={V}" defer></script>{rak}
<script type="application/ld+json">{ld}</script>
</head>
<body>
<a class="skip" href="#main">Hoppa till innehållet</a>
<header class="top"><a class="marke" href="/">Beatnivo</a><nav class="meny" aria-label="Huvudmeny">{meny}</nav><a class="btn btn--liten" href="/kontakt/">Få offert</a>
<details class="mobilmeny"><summary>Meny</summary><nav aria-label="Mobilmeny">{meny}<a href="/fragor/">Vanliga frågor</a><a href="/kontakt/">Kontakt</a></nav></details></header>
<main id="main">
{kr}{kropp}
</main>
<footer><div><a class="marke" href="/">Beatnivo</a><p>Du driver ditt företag. Vi tar hand om din hemsida.</p><p>{TEL}<br><a href="mailto:{MAIL}">{MAIL}</a></p></div>
<nav aria-label="Tjänster"><b>Tjänster</b><a href="/hemsida-smaforetag/">Hemsida till företag</a><a href="/webbshop-bokning/">Butik och bokning</a><a href="/hemsideservice/">Hemsideservice</a><a href="/priser/">Priser</a></nav>
<nav aria-label="För dig som är"><b>För dig som är</b><a href="/hemsida-hantverkare/">Hantverkare</a><a href="/hemsida-salong/">Frisör eller salong</a><a href="/hemsida-restaurang/">Restaurang eller café</a><a href="/guide-foretagshemsida/">Ny på hemsidor: guide</a></nav>
<nav aria-label="Beatnivo"><b>Beatnivo</b><a href="/jobb/">Våra jobb</a><a href="/om/">Om oss</a><a href="/fragor/">Vanliga frågor</a><a href="/kontakt/">Kontakt</a><a href="/integritet/">Integritet och kakor</a></nav></footer>
</body>
</html>
'''
    fil = os.path.join(ROT, url.strip('/'), 'index.html') if index else os.path.join(ROT, '404.html')
    os.makedirs(os.path.dirname(fil), exist_ok=True)
    open(fil, 'w', encoding='utf-8').write(ut)
    if index: SIDOR.append(url)

def huvud(h1, ingress, knapp=True):
    return f'<section class="huvud"><h1>{h1}</h1><p class="ingress">{ingress}</p>' + (f'<p class="knappar">{CTA}</p>' if knapp else '') + '</section>'

# ---------- Startsida
sida('/', 'Hemsida till företag utan krångel | Beatnivo', f'Vi bygger en professionell hemsida åt ditt företag och hjälper dig hålla den uppdaterad. Från {P[0]["pris"]}. Få en kostnadsfri offert.', f'''
<section class="hero"><div class="hero__text"><h1>En professionell hemsida. Utan krångel.</h1>
<p class="ingress">Vi bygger din hemsida och hjälper dig hålla den uppdaterad. Du fokuserar på företaget – vi tar hand om resten.</p>
<p class="knappar">{CTA}<a class="btn btn--linje" href="/jobb/">Se våra hemsidor</a></p>
<p class="liten">Från {pris["Start"]}{MOMS}. Du får priset innan vi börjar.</p></div>
<a class="hero__bild" href="/jobb/" aria-label="Se vårt jobb för NexGen MediQ">{DATOR("(min-width:1000px) 660px, 92vw", False)}{MOBIL(False)}<span>Hemsida vi har byggt: NexGen MediQ</span></a></section>

<section class="problem"><h2>Du driver ditt företag.<br>Vi tar hand om din hemsida.</h2>
<div class="par"><div class="par__rad par__topp" aria-hidden="true"><span>Så är det ofta</span><span>Så gör vi</span></div>
<div class="par__rad"><h3>Det är dyrt att anlita en webbyrå</h3><p>Du ser våra priser här på sidan och får ett fast besked i offerten.</p></div>
<div class="par__rad"><h3>Det tar tid att uppdatera</h3><p>Säg vad som ska ändras, så gör vi det.</p></div>
<div class="par__rad"><h3>AI kan ju bygga en sida åt mig</h3><p>Ja, ett första utkast. Vi gör resten: rätt texter och bilder, domän, Google och ändringarna som kommer sedan.</p></div></div></section>
{APP}


<section><h2>Så fungerar det</h2>{STEG}</section>

<section class="jobb"><div><h2>Hemsidan vi byggde åt NexGen MediQ</h2><p>De säljer medicinteknik till sjukvården i Norden. Vi har gjort hela sidan, på fyra språk, och sköter den i dag.</p>{CITAT}<p class="knappar"><a class="btn btn--linje" href="/jobb/">Läs om jobbet</a></p></div>
<div class="ram">{bild("nexgen-kardiologi", "Sidan Kardiologi på nexgenmediq.com med tre produktområden", 1345, 840, 720, "(min-width:1000px) 640px, 92vw")}</div></section>

<section id="priser"><h2>Tydliga priser</h2><p class="under">Välj det som ligger närmast. Det exakta priset får du i offerten, innan vi börjar. <a href="/priser/">Se vad som kostar extra</a></p>{paket(kort=True)}</section>

<section class="band"><div class="service"><div><h2>Hemsideservice</h2><p class="pris">{SP} <small>per månad, {D["moms"]}</small></p><p>Vi håller hemsidan igång, säker och uppdaterad. Du säger till, vi gör.</p></div><div><ul class="ja"><li>Obegränsat med ändringar av texter, bilder, priser och öppettider</li><li>Uppgraderingar, säkerhetskopior och säker anslutning</li><li>Kundappen, med statistik och dina ändringar</li></ul><p class="knappar"><a class="btn btn--vit" href="/hemsideservice/">Se allt som ingår</a></p></div></div></section>


<section class="fragor"><div><h2>Bra att veta innan du bestämmer dig</h2><p><a href="/fragor/">Alla vanliga frågor</a></p></div>{faq([x for x in FAQ if x[0] in START_FAQ])}</section>

<section class="offert grå" id="offert-form"><div><h2>Redo att ge ditt företag en professionell hemsida?</h2><p>Berätta om ditt företag så hjälper vi dig hitta rätt lösning.</p><p>Hellre ringa eller mejla? {TEL} eller <a href="mailto:{MAIL}">{MAIL}</a></p></div><div>{FORM}</div></section>''',
 [{"@type": "WebSite", "name": "Beatnivo", "url": BAS + "/", "inLanguage": "sv"}])

# ---------- Tjänster
sida('/hemsida-smaforetag/', f'Hemsida till företag från {P[0]["pris"]} | Beatnivo', 'Vi bygger företagshemsidor åt hantverkare, salonger, caféer, konsulter och andra företag. Du berättar, vi gör jobbet.', huvud('Hemsida till företag', 'Din hemsida ska göra en sak: få rätt kunder att höra av sig. Vi bygger den åt dig, från första texten till färdig sida.') + f'''
<section class="grå"><h2>Vad din kund vill veta</h2><div class="tre"><div><h3>Gör ni det jag behöver?</h3><p>Dina tjänster står högst upp, med ord som kunden själv använder.</p></div><div><h3>Kan jag lita på er?</h3><p>Bilder från riktiga jobb, vilka ni är och var ni finns.</p></div><div><h3>Hur får jag tag på er?</h3><p>Telefon, mejl eller formulär ligger alltid nära, även i mobilen.</p></div></div></section>
<section class="text2"><h2>Exempel på vad olika företag behöver</h2><div><h3><a href="/hemsida-hantverkare/">Hantverkare</a></h3><p>Bilder på färdiga jobb, vilka tjänster du tar och ett enkelt sätt att be om offert.</p><h3><a href="/hemsida-salong/">Frisörer och skönhetssalonger</a></h3><p>Behandlingar med priser, öppettider och bokning.</p><h3><a href="/hemsida-restaurang/">Restauranger och caféer</a></h3><p>Meny, öppettider och karta, lätt att läsa på väg dit.</p><h3>Konsulter och tjänsteföretag</h3><p>Vad du hjälper till med, för vem, och hur ett första samtal går till.</p></div></section>
<section class="text2" id="undersidor"><h2>En sida eller flera?</h2><div><p><b>En sida räcker</b> om du har några få tjänster och mest vill finnas på nätet. Det är paketet Start, från {pris["Start"]}.</p><p><b>Flera undersidor passar</b> om du har olika tjänster som kunder söker efter var för sig. En egen sida om till exempel badrum är lättare att hitta på Google än en rad i en lista. Det är paketet Företag, från {pris["Företag"]}.</p><p><a href="/priser/">Jämför paketen</a> eller <a href="/jobb/">se en sida vi har byggt</a>.</p></div></section>
<section><h2>Så fungerar det</h2>{STEG}</section>''' + slut(), [tjanst('Hemsida till företag', '/hemsida-smaforetag/', P[0]['belopp'], 'Design, texter och bygge av hemsida till företag.')], 'Hemsidor')

sida('/webbshop-bokning/', f'Webbshop eller bokning på hemsidan från {P[2]["pris"]} | Beatnivo', 'Låt kunden handla eller boka tid direkt på din hemsida. Vi bygger webbshop och bokningslösning åt företag.', huvud('Webbshop och bokning på din hemsida', f'Låt kunden handla eller boka när det passar dem. Vi bygger lösningen och visar hur du använder den. Från {pris["Premium"]}.') + f'''
<section class="text2" id="butik"><h2>Webbshop</h2><div><p>Passar dig som vill sälja varor även när butiken är stängd, eller som inte har någon butik alls.</p><ul class="ja"><li>Produkter med bild, pris och beskrivning</li><li>Betalning direkt på sidan</li><li>Genomgång av hur du lägger in varor och hanterar ordrar</li></ul></div></section>
<section class="text2" id="bokning"><h2>Bokning</h2><div><p>Passar salonger, konsulter och andra som arbetar med tider. Kunden ser vad som är ledigt och bokar själv.</p><ul class="ja"><li>Kalender på din egen hemsida</li><li>Dina tjänster att välja mellan</li><li>Genomgång av hur du ändrar tider</li></ul></div></section>
<section class="text2"><h2>Bra att veta om kostnader</h2><div><p>Betaltjänster och bokningssystem kan ha egna avgifter. Vi föreslår en lösning och skriver ut vad den kostar i offerten, så att du slipper överraskningar.</p><p>Behöver du inte butik eller bokning än? Börja med en <a href="/hemsida-smaforetag/">enklare hemsida</a> och bygg ut senare.</p></div></section>''' + slut('Vill du sälja eller ta bokningar på nätet?', 'Berätta vad du säljer eller vilka tider du erbjuder, så föreslår vi en lösning.'), [tjanst('Webbshop och bokning', '/webbshop-bokning/', P[2]['belopp'], 'Hemsida med webbshop eller bokningskalender.')], 'Butik och bokning')

sida('/hemsideservice/', f'Hemsida med underhåll för {D["service_pris"]} i månaden | Beatnivo', f'Vi håller din hemsida igång och säker och gör ändringarna åt dig. Obegränsat med ändringar av texter, bilder, priser och öppettider för {D["service_pris"]} i månaden.', huvud(f'Hemsideservice för {SP} i månaden', 'Du behöver inte tänka på tekniken. Vi håller hemsidan igång och ändrar det du ber om.') + f'''
<section class="grå"><h2>Vad du får</h2>{SERVICE}</section>
{APP}
<section class="text2" id="sakerhet"><h2>Vi håller din hemsida säker</h2><div><ul class="ja"><li><b>Säker anslutning,</b> så att webbläsaren inte varnar dina besökare</li><li><b>Säkerhetskopior,</b> så att sidan går att återställa</li><li><b>Uppdateringar</b> när det kommer nya säkerhetsrättningar</li><li><b>Hjälp att få upp sidan igen</b> om något händer</li></ul><p>Ingen kan lova att en hemsida aldrig drabbas av problem. Vi gör det svårare för dem som försöker, och lättare att komma tillbaka.</p></div></section>
<section class="text2"><h2>Så kan det låta</h2><table><thead><tr><th scope="col">Du säger</th><th scope="col">Vi gör</th></tr></thead><tbody><tr><td>”Vi har stängt mellan jul och nyår.”</td><td>Ändrar öppettiderna och lägger en rad högst upp på startsidan.</td></tr><tr><td>”Vi har anställt Amir.”</td><td>Lägger in namn, bild och telefonnummer bland er personal.</td></tr><tr><td>”Priserna höjs den första.”</td><td>Byter prislistan den dagen.</td></tr><tr><td>”Kan man boka tid på sidan?”</td><td>Föreslår en lösning och säger vad den kostar innan vi börjar.</td></tr></tbody></table></section>
<section class="fragor"><h2>Frågor om service</h2>{faq([FAQ[5], FAQ[-1], FAQ[3], FAQ[4], FAQ[1]])}</section>''' + slut('Slipp tänka på hemsidan', 'Berätta vilken sida det gäller och vad du behöver hjälp med.'), [tjanst('Hemsideservice', '/hemsideservice/', int(''.join(c for c in D['service_pris'] if c.isdigit())), 'Drift, säkerhetskopior, säkerhetsuppdateringar och obegränsade innehållsändringar.', True)], 'Hemsideservice')

sida('/priser/', f'Vad kostar en hemsida? Priser från {P[0]["pris"]} | Beatnivo', f'Hemsida från {P[0]["pris"]}, företagssida från {P[1]["pris"]}, butik eller bokning från {P[2]["pris"]}. Se vad som ingår och vad som kostar extra.', huvud('Vad kostar en hemsida?', 'Här ser du våra priser och vad som ingår. Det exakta priset får du i en offert, innan vi börjar.', False) + f'''
<section class="tatt">{paket('h2')}</section>
<section class="grå"><h2>Hemsideservice, {SP} per månad</h2><p class="under">Frivilligt, till alla paket.</p>{SERVICE}</section>
<section class="text2"><h2>Domän</h2><div><p>Vi hittar en ledig adress, registrerar den i ditt företags namn och kopplar den till sidan. Du betalar det den kostar, utan påslag. Årsavgiften står i offerten.</p></div></section>
<section class="text2"><h2>Vad gör att priset blir högre?</h2><div><p>”Från” betyder att en mindre sida hamnar på det priset. Det som brukar göra en sida dyrare är fler undersidor, flera språk, många produkter eller funktioner som behöver byggas särskilt.</p></div></section>''' + slut('Vill du veta vad just din sida kostar?', 'Beskriv kort vad du behöver, så får du ett pris.'), [tjanst('Hemsida ' + p['namn'], '/priser/', p['belopp'], p['for']) for p in P], 'Priser')

# ---------- Branscher och guide
def bransch(url, krumma, h1, titel, besk, ingress, behov, sidor, tips, fragor, paketnamn):
    pk = next(p for p in P if p['namn'] == paketnamn)
    sida(url, titel, besk, huvud(h1, ingress) + f'''
<section class="grå"><h2>{behov[0]}</h2><div class="tre">{"".join(f"<div><h3>{a}</h3><p>{b}</p></div>" for a, b in behov[1])}</div></section>
<section class="text2"><h2>Det här föreslår vi</h2><div><ul class="ja">{"".join(f"<li>{x}</li>" for x in sidor)}</ul><p>Det här motsvarar ofta paketet {pk["namn"]}, från {nb(pk["pris"])}. <a href="/priser/">Jämför paketen</a>.</p></div></section>
<section class="text2"><h2>{tips[0]}</h2><div>{"".join(f"<p>{x}</p>" for x in tips[1])}</div></section>
<section class="fragor"><h2>Vanliga frågor</h2>{faq(fragor)}</section>''' + slut(), [tjanst(h1, url, pk['belopp'], besk), {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in fragor]}], krumma)

bransch('/hemsida-hantverkare/', 'Hantverkare', 'Hemsida till hantverkare', f'Hemsida till hantverkare och byggföretag från {P[1]["pris"]} | Beatnivo', 'Hemsida för snickare, målare, elektriker, rörmokare och byggföretag. Visa dina jobb och få in fler offertförfrågningar.',
 'Kunden vill se vad du har gjort och snabbt kunna fråga vad det kostar. Vi bygger sidan medan du är ute på jobb.',
 ('Det kunden letar efter', [('Tar ni den här sortens jobb?', 'En egen del för varje tjänst, till exempel badrum, kök, altan eller målning.'), ('Hur blir det?', 'Bilder före och efter säger mer än långa texter.'), ('Vad kostar det?', 'Ett enkelt offertformulär där kunden kan beskriva jobbet.')]),
 ['Startsida med tjänster, område och telefonnummer', 'En sida för varje tjänst du vill sälja mer av', 'Bildgalleri med färdiga jobb', 'Om företaget, med behörigheter och försäkring om du har det', 'Kontakt och offertformulär'],
 ('Bilderna gör jobbet', ['Du behöver ingen fotograf för att komma igång. Ta två bilder på varje jobb med mobilen: en innan du börjar och en när det är klart, från samma plats. Torka av linsen och fota i dagsljus.', 'Fråga alltid kunden om det är okej att du visar bilden.']),
 [('Kan kunden be om offert direkt på sidan?', 'Ja. Offertformulär ingår i paketet Företag. Kunden kan beskriva jobbet och lämna sina uppgifter.'), ('Kan jag lägga till nya jobb senare?', f'Ja. Med hemsideservice för {SP} i månaden skickar du bilderna, så lägger vi in dem.'), ('Behöver jag en sida per tjänst?', 'Det är en fördel om du har flera tjänster. Den som söker efter badrumsrenovering hittar lättare en sida som handlar om just det.')], 'Företag')

bransch('/hemsida-salong/', 'Salong', 'Hemsida till frisör och salong', f'Hemsida till frisör och skönhetssalong från {P[0]["pris"]} | Beatnivo', 'Hemsida för frisörer, nagelsalonger, hudvård och massage. Prislista, öppettider och bokning på ett ställe.',
 'Behandlingar, priser, öppettider och bokning. Allt en ny kund vill veta, lätt att hitta i mobilen.',
 ('Det kunden letar efter', [('Vad kostar det?', 'En tydlig prislista som är lätt att läsa i mobilen.'), ('När kan jag komma?', 'Öppettider och en knapp för att boka eller ringa.'), ('Passar det mig?', 'Bilder från salongen och på ditt arbete, och vilka som jobbar där.')]),
 ['Startsida med öppettider, adress och bokningsknapp', 'Behandlingar med priser', 'Bilder från salongen', 'Personal', 'Länk till ditt bokningssystem, om du har ett'],
 ('Har du redan ett bokningssystem?', ['Då behöver du inte byta. Vi kan länka till det från en tydlig knapp på hemsidan. Det räcker ofta med paketet Start.', f'Vill du i stället ha bokningen på din egen sida är det paketet Premium, från {pris["Premium"]}. Bokningssystemet kan ha en egen avgift, och den står i så fall i offerten.']),
 [('Kan jag ändra prislistan?', f'Ja. Med hemsideservice för {SP} i månaden skickar du de nya priserna, så byter vi dem.'), ('Kan kunden boka på hemsidan?', f'Ja, med paketet Premium från {pris["Premium"]}. Har du redan ett bokningssystem kan vi länka till det.'), ('Räcker Instagram?', 'Instagram är bra för bilder, men på en egen hemsida hittar kunden pris, öppettider och adress direkt. De två fungerar bra ihop.')], 'Start')

bransch('/hemsida-restaurang/', 'Restaurang och café', 'Hemsida till restaurang och café', f'Hemsida till restaurang och café från {P[0]["pris"]} | Beatnivo', 'Hemsida för restauranger, caféer och bagerier. Meny, öppettider och karta som är lätta att läsa i mobilen.',
 'Gästen står på gatan med mobilen i handen. Meny, öppettider och vägen dit ska synas direkt.',
 ('Det gästen letar efter', [('Vad finns att äta?', 'Menyn som vanlig text, inte som en pdf man måste förstora.'), ('Har ni öppet nu?', 'Öppettider högst upp, även för helgdagar.'), ('Var ligger ni?', 'Adress och karta med ett tryck.')]),
 ['Startsida med öppettider, adress och karta', 'Meny med priser', 'Bilder på maten och lokalen', 'Kontakt för sällskap och beställningar'],
 ('Menyn ska vara lätt att ändra', ['En meny som inte stämmer gör gäster besvikna. Därför bygger vi den som text på sidan, så att den går snabbt att uppdatera och syns när någon söker på en rätt.', 'Tänk på att gästen ska kunna få veta om en rätt innehåller allergener. Skriv det i menyn eller be gästen fråga personalen.']),
 [('Kan ni byta lunchmenyn varje vecka?', f'Ja. Ändringar av meny och priser ingår i hemsideservice för {SP} i månaden. Skicka menyn, så lägger vi in den.'), ('Kan gäster boka bord på sidan?', f'Ja, med paketet Premium från {pris["Premium"]}, eller med en länk till ett bokningssystem du redan har.'), ('Varför inte menyn som pdf?', 'En pdf är svår att läsa i mobilen och krångligare att uppdatera. Text på sidan fungerar bättre för både gäster och sökmotorer.')], 'Start')

STEGGUIDE = [('Bestäm vad sidan ska leda till', 'Ska kunden ringa, be om offert, boka eller handla? Välj en sak som är viktigast. Den ska synas utan att man behöver leta.'),
 ('Välj en domän', 'Ta en kort adress som är lätt att säga i telefon, helst ditt företagsnamn. Se till att den registreras på ditt företag och inte på den som bygger sidan.'),
 ('Skriv ner dina tjänster med kundens ord', 'Skriv det kunden skulle säga. ”Laga läckande kran” är tydligare än ”VVS-service”. Skriv gärna ut priser eller från-priser.'),
 ('Samla bilder', 'Riktiga bilder på dig, dina jobb och din lokal ger mer förtroende än köpta bilder. Mobilkameran räcker i dagsljus.'),
 ('Gör det lätt att nå dig', 'Telefon, mejl, adress och öppettider på varje sida. Ha också med företagsnamn och organisationsnummer.'),
 ('Testa i mobilen', 'Öppna sidan på din egen telefon. Går texten att läsa? Går det att trycka på knapparna? Laddar den snabbt?'),
 ('Berätta för Google att sidan finns', 'Lägg till sidan i Google Search Console och skapa en företagsprofil på Google om du tar emot kunder. Båda är gratis.'),
 ('Håll den aktuell', 'Fel öppettider är värre än inga alls. Bestäm vem som uppdaterar sidan, och gör det direkt när något ändras.')]
sida('/guide-foretagshemsida/', 'Skapa företagshemsida: guide i 8 steg | Beatnivo', 'Så skapar du en hemsida till ditt företag, steg för steg: mål, domän, texter, bilder, mobil och Google. För dig som är ny.', huvud('Så skapar du en företagshemsida', 'Åtta steg som fungerar vare sig du gör sidan själv eller tar hjälp.', False) + f'''
<section class="tatt smal"><h2 class="mini">Kort svar</h2><p>Bestäm vad kunden ska göra på sidan, skaffa en domän i företagets namn, beskriv dina tjänster med vanliga ord, använd riktiga bilder och gör det lätt att kontakta dig. Testa i mobilen och anmäl sidan till Google.</p></section>
<section class="tatt"><h2>Steg för steg</h2><ol class="steg steg--lista">{"".join(f"<li><h3>{a}</h3><p>{b}</p></li>" for a, b in STEGGUIDE)}</ol></section>
<section class="text2 grå"><h2>Vill du ha hjälp?</h2><div><p>Lägg tiden på kunderna, så tar vi hand om hemsidan. Hos oss kostar en enkel sida från {pris["Start"]}, och för {SP} i månaden sköter vi den åt dig. <a href="/priser/">Se vad som ingår</a>.</p></div></section>''' + slut(), [{"@type": "Article", "headline": "Så skapar du en företagshemsida", "inLanguage": "sv", "datePublished": DATUM, "dateModified": DATUM, "author": {"@id": BAS + "/#org"}, "publisher": {"@id": BAS + "/#org"}, "mainEntityOfPage": BAS + "/guide-foretagshemsida/", "image": BAS + "/og.jpg"}], 'Guide')

# ---------- Jobb, om, frågor, kontakt
sida('/jobb/', 'Hemsidor vi har byggt | Beatnivo', 'Se hemsidan vi byggde åt NexGen MediQ: medicinteknik på fyra språk, som vi också sköter.', huvud('Hemsidor vi har byggt', 'Här visar vi bara riktiga jobb, med länk så att du kan titta själv.', False) + f'''
<article class="projekt"><div class="projekt__bild">{DATOR("(min-width:1000px) 900px, 92vw", False)}{MOBIL(False)}</div>
<div class="projekt__text"><div><h2>NexGen MediQ</h2><dl><div><dt>Bransch</dt><dd>Medicinteknik</dd></div><div><dt>Vi gjorde</dt><dd>Hela hemsidan</dd></div><div><dt>I dag</dt><dd>Vi sköter sidan</dd></div></dl><p class="knappar"><a class="btn" href="https://www.nexgenmediq.com/" rel="noopener">Besök nexgenmediq.com</a></p></div>
<div><p>NexGen MediQ säljer medicinteknisk utrustning till sjukvården i Sverige, Norge och på Island. Sidan behövde fungera för flera länder och göra det lätt att hitta rätt bland många produkter.</p><p>Sidan finns på svenska, norska, isländska och engelska. Produkterna är ordnade efter vårdområde. Upphandlare har en egen sida, och den som är intresserad kan boka en visning.</p>{CITAT}</div></div>
<div class="ram">{bild("nexgen-kardiologi", "Sidan Kardiologi på nexgenmediq.com med tre produktområden", 1345, 840, 720, "(min-width:1240px) 1160px, 92vw")}</div></article>''' + slut('Vill du ha en egen sida att visa upp?'), [{"@type": "CreativeWork", "name": "Hemsida för NexGen MediQ", "url": "https://www.nexgenmediq.com/", "creator": {"@id": BAS + "/#org"}}], 'Våra jobb')

sida('/om/', 'Om Beatnivo – vi bygger hemsidor åt företag', 'Beatnivo bygger hemsidor åt företag och sköter dem efteråt. Läs om hur vi arbetar.', huvud('Du driver ditt företag. Vi tar hand om din hemsida.', 'Beatnivo bygger hemsidor åt företag och sköter dem efteråt.', False) + f'''
<section class="text2 tatt"><h2>Vem bakom</h2><div><p><strong>Otto Nettelbladt</strong>, grundare av Beatnivo i Stockholm.</p></div></section>
<section class="text2 tatt"><h2>Därför finns vi</h2><div><p>Många företagare vet att de borde ha en bra hemsida, men har varken tid eller lust att lära sig hur man gör. Det ska inte behöva stoppa någon. Därför gör vi hela jobbet och pratar vanlig svenska under tiden.</p></div></section>
<section class="text2 grå"><h2>Det här kan du kontrollera själv</h2><div><h3>Ett riktigt jobb</h3><p>Vi har byggt <a href="https://nexgenmediq.com" rel="noopener">nexgenmediq.com</a>, på fyra språk, och sköter sidan i dag. Gå in och titta.</p>{CITAT}<h3>Öppna priser</h3><p>Alla priser står på <a href="/priser/">prissidan</a>. Du behöver inte ringa för att få veta vad det kostar.</p><h3>Appen</h3><p>Du kan <a href="/app/demo/">prova kundappen</a> innan du bestämmer dig.</p></div></section>
<section class="text2"><h2>Så arbetar vi</h2><div><h3>Du vet priset innan</h3><p>Allt står i offerten: vad som ingår, vad det kostar och vad som gäller.</p><h3>Du bestämmer</h3><p>Inget publiceras förrän du har sett det och sagt ja.</p><h3>Domänen är din</h3><p>Den står på ditt företag, inte på oss.</p><h3>Vi finns kvar</h3><p>Med <a href="/hemsideservice/">hemsideservice</a> säger du till när något ska ändras. Så arbetar vi med <a href="/jobb/">NexGen MediQ</a> i dag.</p></div></section>''' + slut(), [], 'Om oss')

sida('/fragor/', 'Vanliga frågor om hemsida till företag | Beatnivo', 'Svar om pris, domän, ändringar, webbhotell, SEO och hur det går till när vi bygger din hemsida.', huvud('Vanliga frågor', 'Hittar du inte svaret? Mejla så svarar vi.', False) + f'<section class="tatt smal">{faq(FAQ)}</section>' + slut(), [{"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in FAQ]}], 'Vanliga frågor')

sida('/kontakt/', 'Få en kostnadsfri offert på hemsida | Beatnivo', 'Berätta kort om ditt företag och vad du behöver, så får du en kostnadsfri offert på en hemsida.', f'''<section class="offert offert--sida"><div><h1>Få en kostnadsfri offert</h1><p class="ingress">Några rader räcker. Du förbinder dig inte till något.</p><h2 class="mini">Det här händer sedan</h2><ol class="enkel"><li>Vi läser och hör av oss om något är oklart.</li><li>Du får en offert med pris och vad som ingår.</li><li>Säger du ja börjar vi.</li></ol><h2 class="mini">Ring eller mejla direkt</h2><p>{TEL}<br><a href="mailto:{MAIL}">{MAIL}</a></p></div><div>{FORM}</div></section>''', [{"@type": "ContactPage", "name": "Kontakt", "url": BAS + "/kontakt/"}], 'Kontakt')

sida('/integritet/', 'Integritet och kakor | Beatnivo', 'Så hanterar Beatnivo dina uppgifter när du besöker sidan eller ber om en offert.', huvud('Integritet och kakor', 'Vi samlar in så lite som möjligt. Här står vad som gäller.', False) + f'''<section class="tatt smal prosa">
<h2 id="kakor">Kakor (cookies)</h2><p>Vi använder inga kakor och sparar inget i din webbläsare när du besöker beatnivo.com. Loggar du in i kundappen sparas din inloggning i webbläsaren, så att du slipper logga in varje gång. Den försvinner när du loggar ut. Börjar vi med kakor frågar vi dig först och skriver här vilka det gäller.</p>
<h2 id="besok">Så räknar vi besök</h2><p>Vi räknar hur många som besöker sidan med tjänsten GoatCounter. Då ser vi vilka sidor som lästs, vilken sida besökarna kom från, vilket land de är i, språk, typ av webbläsare och skärmbredd. Det går inte att se vem du är. GoatCounter använder din IP-adress för att inte räkna samma besök två gånger. Den ligger i minnet i högst åtta timmar och sparas inte i statistiken. Uppgifterna finns på servrar i Finland och Tyskland. Läs mer i <a href="https://www.goatcounter.com/help/privacy" rel="noopener">GoatCounters integritetspolicy</a>.</p><p>Vi har också en egen räknare, samma som våra kunder kan ha på sina hemsidor. Den sparar bara antal per dag: besök, visade sidor, tryck på telefonnumret, ifyllda formulär och vilken webbplats besökarna kom från. Är du inloggad i kundappen räknas du inte. Siffrorna ligger hos Supabase i Frankfurt, som kan logga tekniska uppgifter, som IP-adress, av säkerhetsskäl.</p>
<h2 id="mejl">Om du har fått ett mejl från oss</h2><p>Länken till beatnivo.com i våra mejl till företag kan innehålla företagets namn. Öppnar någon den ser vi vilket företag mejlet gick till och vilken dag, men inte vem som klickade. Vi använder det bara för att veta vilka som kan vara intresserade. Vill du inte bli räknad skriver du beatnivo.com direkt i webbläsaren. Mejla oss om du vill att uppgiften tas bort eller att vi slutar höra av oss.</p>
<h2 id="appen">Kundappen</h2><p>Har du ett konto i kundappen sparar vi din e-post, ditt lösenord i krypterad form, de ändringar du ber om eller godkänner och det du skriver och skickar bilder på i chatten. Chatten kan bara läsas av dig och Beatnivo. Uppgifter om var en bild är tagen tas bort innan den skickas. Vi använder det bara för att sköta din hemsida. Uppgifterna ligger hos Supabase i Frankfurt. Vill du att kontot tas bort säger du till.</p>
<h2>När du ber om en offert</h2><p>När du skickar formuläret sparar vi det du skrivit: namn, företag, e-post, typ av hemsida, behov och eventuell budget. Uppgifterna ligger hos Supabase i Frankfurt och bara Beatnivo kan läsa dem.</p>
<h2>Vad vi använder uppgifterna till</h2><p>Vi använder dem för att svara dig, ta fram en offert och, om du blir kund, göra jobbet. Vi säljer dem inte och använder dem inte till reklam. Mejlen hanteras i Gmail, som drivs av Google.</p><p>Vi tar bort förfrågningar som inte leder till något när vi inte längre behöver dem. Uppgifter om kunder sparas så länge lagen kräver det, till exempel för bokföring.</p>
<h2>Dina rättigheter</h2><p>Du kan be att få se, rätta eller ta bort de uppgifter vi har om dig. Mejla <a href="mailto:{MAIL}">{MAIL}</a>. Är du missnöjd med hur vi hanterar dem kan du klaga hos Integritetsskyddsmyndigheten.</p>
<h2>Var sidan ligger</h2><p>Sidan ligger på GitHub Pages. GitHub kan logga tekniska uppgifter, som IP-adress, av säkerhetsskäl.</p></section>''', [], 'Integritet')

sida('/404', 'Sidan finns inte | Beatnivo', 'Sidan finns inte.', '<section class="huvud"><h1>Sidan finns inte</h1><p class="ingress">Adressen kan ha ändrats. Spelen som låg här tidigare är borttagna, och Beatnivo bygger nu hemsidor åt företag.</p><p class="knappar"><a class="btn" href="/">Till startsidan</a><a class="btn btn--linje" href="/kontakt/">Kontakta oss</a></p></section>', index=False)

open(os.path.join(ROT, 'sitemap.xml'), 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'  <url><loc>{BAS}{u}</loc><lastmod>{DATUM}</lastmod></url>\n' for u in SIDOR) + '</urlset>\n')
open(os.path.join(ROT, 'robots.txt'), 'w').write(f'User-agent: *\nAllow: /\nDisallow: /_src/\n\nSitemap: {BAS}/sitemap.xml\n')
print('Byggde', len(SIDOR), 'sidor')

# ---------- llms.txt: kort fakta för AI-tjänster
ren = lambda x: html.unescape(x).replace('\xa0', ' ')
rad = [f'# Beatnivo', '', f'> Beatnivo bygger hemsidor åt företag i Sverige och sköter dem efteråt. Hemsida från {P[0]["pris"]}. Löpande service för {D["service_pris"]} i månaden. Kontakt: {MAIL}, {D["telefon"]}', '',
 'Kunden berättar om företaget, får en kostnadsfri offert, granskar ett utkast och godkänner innan något publiceras. Domänen registreras i kundens namn och debiteras till självkostnad.', '', '## Priser', '']
rad += [f'- {p["namn"]}, från {p["pris"]}: {p["for"]} Ingår: {"; ".join(p["ingar"])}. Kostar extra: {"; ".join(p["extra"])}.' for p in P]
rad += [f'- Hemsideservice, {D["service_pris"]} per månad: drift, uppgraderingar, säker anslutning, säkerhetskopior, säkerhetsuppdateringar och obegränsat med ändringar av texter, bilder, priser och öppettider. Nya undersidor, nya funktioner och ny design prissätts separat.', '', '', '', '## Kundappen', '', f'Ingår i hemsideservice för {D["service_pris"]} i månaden. Kunden ser besöken på sin hemsida, godkänner ändringar innan de publiceras och ber om nya ändringar. Fungerar i mobilens webbläsare. Demo: {BAS}/app/demo/', '', '## Sidor', '']
rad += [f'- [{n}]({BAS}{u}): {b}' for u, n, b in [('/hemsida-smaforetag/', 'Hemsida till företag', 'vad som ingår och vad olika företag behöver'), ('/webbshop-bokning/', 'Webbshop och bokning', 'sälja eller ta bokningar på hemsidan'), ('/hemsideservice/', 'Hemsideservice', 'underhåll och ändringar'), ('/priser/', 'Priser', 'paket, tillägg och domän'), ('/hemsida-hantverkare/', 'Hemsida till hantverkare', 'innehåll, bilder och offertförfrågningar'), ('/hemsida-salong/', 'Hemsida till frisör och salong', 'prislista, öppettider och bokning'), ('/hemsida-restaurang/', 'Hemsida till restaurang och café', 'meny, öppettider och karta'), ('/guide-foretagshemsida/', 'Guide: skapa företagshemsida', 'åtta steg för den som är ny'), ('/jobb/', 'Våra jobb', 'hemsidan för NexGen MediQ, medicinteknik på fyra språk'), ('/om/', 'Om Beatnivo', 'hur vi arbetar'), ('/kontakt/', 'Kontakt', 'be om en kostnadsfri offert')]]
rad += ['', '## Vanliga frågor', ''] + [f'### {q}\n\n{ren(a)}\n' for q, a in FAQ]
open(os.path.join(ROT, 'llms.txt'), 'w', encoding='utf-8').write('\n'.join(rad))
