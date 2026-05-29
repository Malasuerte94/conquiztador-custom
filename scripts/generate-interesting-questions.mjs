import fs from 'node:fs'
import path from 'node:path'

const outputFile = path.resolve('apps/api/src/questions.generated.ts')
const targetPerCategory = 1000

const templates = [
  (ctx, item) => `Ce descrie cel mai bine "${item.term}" ${ctx}?`,
  (ctx, item) => `Care varianta explica cel mai corect "${item.term}" ${ctx}?`,
  (ctx, item) => `De ce conteaza "${item.term}" ${ctx}?`,
  (ctx, item) => `Daca cineva mentioneaza "${item.term}" ${ctx}, la ce se refera cel mai probabil?`,
  (ctx, item) => `Care afirmatie despre "${item.term}" este corecta ${ctx}?`,
  (ctx, item) => `Ce efect practic are "${item.term}" ${ctx}?`,
  (ctx, item) => `Care alegere ar demonstra ca intelegi "${item.term}" ${ctx}?`,
  (ctx, item) => `Cum ai explica pe scurt "${item.term}" ${ctx}?`,
  (ctx, item) => `Care descriere este cea mai precisa pentru "${item.term}" ${ctx}?`,
  (ctx, item) => `Ce raspuns ar fi cel mai bun intr-un quiz despre "${item.term}" ${ctx}?`,
  (ctx, item) => `Care enunt separa cel mai bine "${item.term}" de conceptele apropiate ${ctx}?`,
  (ctx, item) => `Care este ideea de baza pentru "${item.term}" ${ctx}?`,
  (ctx, item) => `Ce problema sau nevoie acopera "${item.term}" ${ctx}?`,
  (ctx, item) => `Ce concluzie corecta poti trage despre "${item.term}" ${ctx}?`,
  (ctx, item) => `Care optiune se potriveste cu "${item.term}" intr-un scenariu real ${ctx}?`,
  (ctx, item) => `Ce inseamna sa folosesti corect "${item.term}" ${ctx}?`,
  (ctx, item) => `Care este interpretarea cea mai precisa pentru "${item.term}" ${ctx}?`,
  (ctx, item) => `Daca apare "${item.term}" intr-o discutie ${ctx}, ce trebuie retinut?`,
  (ctx, item) => `Care dintre urmatoarele este adevarata despre "${item.term}" ${ctx}?`,
  (ctx, item) => `Ce varianta ar trebui aleasa pentru "${item.term}" ${ctx}?`
]

const numericTemplates = [
  (ctx, item) => `${item.prompt}? Raspunde cu un numar${item.unit ? ` (${item.unit})` : ''}.`,
  (ctx, item) => `Aproximativ cat este valoarea corecta pentru: ${item.prompt} ${ctx}?`,
  (ctx, item) => `Introdu numarul cel mai apropiat: ${item.prompt}`,
  (ctx, item) => `Estimare rapida: ${item.prompt}`,
  (ctx, item) => `Care este numarul corect sau cel mai apropiat pentru: ${item.prompt}?`,
  (ctx, item) => `Fara variante: ${item.prompt}`,
  (ctx, item) => `Raspuns numeric: ${item.prompt}`,
  (ctx, item) => `Cat ar trebui introdus pentru intrebarea: ${item.prompt}?`,
  (ctx, item) => `Cine este cel mai aproape castiga: ${item.prompt}`,
  (ctx, item) => `Completeaza cu numar: ${item.prompt}`
]

const hardChoiceTemplates = [
  (ctx, item) => `Intr-un scenariu real ${ctx}, care interpretare a termenului "${item.term}" este cea corecta?`,
  (ctx, item) => `Ce raspuns ar separa corect "${item.term}" de concepte apropiate ${ctx}?`,
  (ctx, item) => `Daca un coleg confunda "${item.term}" cu alt mecanism ${ctx}, ce explicatie il corecteaza?`,
  (ctx, item) => `Care afirmatie despre "${item.term}" ramane corecta chiar si intr-o discutie tehnica mai stricta ${ctx}?`,
  (ctx, item) => `Ce decizie ar arata ca intelegi corect rolul lui "${item.term}" ${ctx}?`,
  (ctx, item) => `Care optiune descrie efectul practic al lui "${item.term}" fara sa il amestece cu alt concept ${ctx}?`,
  (ctx, item) => `Ai de ales intre patru explicatii plauzibile. Care este pentru "${item.term}" ${ctx}?`,
  (ctx, item) => `Ce enunt ar fi cel mai greu de respins despre "${item.term}" ${ctx}?`,
  (ctx, item) => `Care descriere identifica precis "${item.term}", nu doar ceva asemanator ${ctx}?`,
  (ctx, item) => `In ce sens este folosita corect notiunea "${item.term}" ${ctx}?`,
  (ctx, item) => `Ce formulare evita cea mai probabila confuzie despre "${item.term}" ${ctx}?`,
  (ctx, item) => `Care raspuns este corect daca intrebarea testeaza nu memorarea, ci intelegerea lui "${item.term}" ${ctx}?`,
  (ctx, item) => `Care varianta ar fi acceptata intr-un review serios despre "${item.term}" ${ctx}?`,
  (ctx, item) => `Care explicatie pentru "${item.term}" nu cade in capcana unui termen vecin ${ctx}?`,
  (ctx, item) => `Daca trebuie sa justifici folosirea lui "${item.term}" ${ctx}, ce spui?`,
  (ctx, item) => `Care dintre urmatoarele descrie cel mai exact responsabilitatea lui "${item.term}" ${ctx}?`,
  (ctx, item) => `Ce raspuns diferentiaza cel mai bine "${item.term}" intr-un quiz greu ${ctx}?`,
  (ctx, item) => `Care optiune ramane adevarata pentru "${item.term}" si falsa pentru distractorii apropiati ${ctx}?`,
  (ctx, item) => `Ce explicatie ar prinde cel mai probabil un jucator/programator neatent la "${item.term}" ${ctx}?`,
  (ctx, item) => `Care este alegerea corecta pentru "${item.term}" cand toate variantele suna tehnic ${ctx}?`
]

const hardNumericTemplates = [
  (ctx, item) => `${item.prompt}? Raspunde numeric${item.unit ? ` (${item.unit})` : ''}.`,
  (ctx, item) => `Estimare precisa ${ctx}: ${item.prompt}.`,
  (ctx, item) => `Intr-un duel rapid, ce numar completeaza corect: ${item.prompt}?`,
  (ctx, item) => `Fara variante ajutatoare: ${item.prompt}.`,
  (ctx, item) => `Care este valoarea exacta sau standard pentru: ${item.prompt}?`,
  (ctx, item) => `Ce numar ar trebui introdus daca stii standardul, nu doar intuitia: ${item.prompt}?`,
  (ctx, item) => `Intrebare capcana ${ctx}: ${item.prompt}.`,
  (ctx, item) => `Completeaza numeric cazul concret: ${item.prompt}.`,
  (ctx, item) => `Care este numarul pe care l-ai folosi intr-o discutie tehnica despre: ${item.prompt}?`,
  (ctx, item) => `Cat este raspunsul corect pentru: ${item.prompt}?`
]

const specs = [
  {
    category: 'romania-1990-2026',
    prefix: 'ro',
    context: 'in Romania dupa 1990',
    rows: `
constitutie|Constitutia Romaniei|Stabileste regulile fundamentale ale statului si drepturile principale|Fixeaza scorurile alegerilor inainte de vot;Inlocuieste toate legile europene automat;Stabileste preturile alimentelor in magazine|Constitutia este reperul principal pentru organizarea statului si drepturile cetatenilor.|1
separatia-puterilor|Separatia puterilor|Imparte autoritatea intre legislativ, executiv si justitie|Concentreaza toate deciziile intr-un singur minister;Elimina complet controlul public;Da putere nelimitata primarilor|Separatia puterilor limiteaza abuzul si creeaza control reciproc intre institutii.|2
parlament|Parlamentul|Adopta legi si controleaza politic Guvernul prin mecanisme constitutionale|Administreaza direct toate scolile din tara;Alege automat toti judecatorii locali;Stabileste cursul valutar in fiecare dimineata|Parlamentul este autoritatea legislativa centrala intr-o democratie parlamentara sau semi-prezidentiala.|1
guvern|Guvernul|Conduce administratia publica si aplica politicile publice|Judeca dosare penale in prima instanta;Alege presedintele prin vot intern;Scrie hotararile Curtii Constitutionale|Guvernul este partea executiva care pune in practica politici si gestioneaza administratia.|1
presedinte|Presedintele Romaniei|Reprezinta statul roman si are roluri in mediere, securitate si politica externa|Numeste direct toti primarii din tara;Stabileste toate taxele locale fara Parlament;Controleaza fiecare contract privat|Presedintele are atributii constitutionale, dar nu conduce singur toate domeniile statului.|2
curtea-constitutionala|Curtea Constitutionala|Verifica situatii de constitutionalitate si conflicte juridice constitutionale|Calculeaza inflatia lunara;Licentiaza serverele de internet;Organizeaza campionate nationale|Curtea Constitutionala intervine in cazurile prevazute de Constitutie si lege.|3
avocatul-poporului|Avocatul Poporului|Apara drepturi si libertati in raport cu autoritatile publice|Reprezinta automat toate firmele in instanta comerciala;Conduce sedintele Guvernului;Emite bancnote noi|Instituatia poate sesiza probleme de drepturi si poate ataca acte normative in anumite conditii.|3
alegeri-locale|Alegerile locale|Stabilesc primarii, consiliile locale si consiliile judetene|Aleg direct membrii Comisiei Europene;Numesc judecatorii constitutionali;Schimba automat Constitutia|Alegerile locale decid conducerea administratiei locale.|1
primar|Primarul|Conduce administratia publica locala a unei comune, oras sau municipiu|Aproba toate legile nationale;Conduce armata Romaniei;Stabileste dobanda de politica monetara|Primarul gestioneaza servicii si proiecte locale in limitele legii.|1
consiliu-judetean|Consiliul Judetean|Coordoneaza servicii si proiecte de interes judetean|Administreaza direct toate companiile private;Decide sentinte penale;Stabileste programul televiziunilor nationale|Consiliul Judetean are atributii de administratie publica la nivel de judet.|2
prefect|Prefectul|Reprezinta Guvernul in teritoriu si verifica legalitatea unor acte locale|Este ales direct ca primar al judetului;Conduce Parlamentul;Stabileste manualele scolare singur|Prefectul tine legatura dintre Guvern si administratia locala.|3
aderare-ue|Aderarea la Uniunea Europeana|A adus participare la piata unica si reguli comune europene|A scos Romania automat din NATO;A desfiintat limba romana;A inlocuit toate alegerile nationale|Romania a intrat in UE in 2007, cu drepturi si obligatii europene.|2
nato|Apartenenta la NATO|Leaga Romania de principiul apararii colective intre aliati|Interzice existenta armatei nationale;Transforma Parlamentul in comandament militar;Stabileste salariul minim european|NATO se bazeaza pe aparare colectiva si cooperare de securitate.|2
schengen|Spatiul Schengen|Reduce controalele la frontierele interne intre state participante|Mutarea granitelor dintre judete;Eliminarea tuturor actelor de identitate;Introducerea unei monede locale noi|Schengen usureaza circulatia prin reguli comune la frontiere.|2
piata-unica|Piata unica europeana|Permite circulatia mai libera a bunurilor, serviciilor, capitalului si persoanelor|Blocheaza comertul intre statele membre;Interzice complet firmele mici;Inlocuieste toate parlamentele nationale|Piata unica este un beneficiu major al integrarii europene.|2
fonduri-europene|Fondurile europene|Finanteaza proiecte eligibile prin programe si reguli europene|Sunt premii acordate aleator la loto;Inlocuiesc orice buget local fara conditii;Pot fi folosite fara documente si control|Fondurile europene sustin investitii, dar cer proiecte, cofinantare si verificari.|2
pnrr|PNRR|Este un plan de reforme si investitii legat de mecanismul european de redresare|Este o liga sportiva privata;Este un protocol de chat pentru gaming;Este moneda digitala a Romaniei|PNRR combina tinte, jaloane, reforme si finantari pentru redresare si rezilienta.|3
bnr|Banca Nationala a Romaniei|Are rol in politica monetara, stabilitate financiara si emisiune monetara|Alege primarii municipiilor;Scrie programele scolare;Judeca recursuri penale|BNR este banca centrala, separata de rolurile Guvernului si Parlamentului.|3
inflatie|Inflatia|Inseamna cresterea generala a preturilor si scaderea puterii de cumparare|Inseamna reducerea tuturor taxelor la zero;Inseamna cresterea automata a populatiei;Inseamna mutarea granitelor tarii|Inflatia afecteaza costul vietii si deciziile economice.|1
denominare-leu|Denominarea leului|A taiat patru zerouri din moneda, fara sa schimbe valoarea reala a banilor|A introdus automat euro in Romania;A eliminat bancnotele si monedele;A schimbat capitala tarii|In 2005, 10.000 lei vechi au devenit 1 leu nou.|2
pib|PIB-ul|Masoara valoarea bunurilor si serviciilor produse intr-o perioada|Masoara doar numarul de parlamentari;Masoara lungimea autostrazilor;Masoara viteza medie de internet|PIB-ul este un indicator economic agregat, nu o masura perfecta a bunastarii.|2
deficit-bugetar|Deficitul bugetar|Apare cand cheltuielile publice depasesc veniturile publice|Apare cand exporturile sunt mereu egale cu importurile;Inseamna ca nu exista datorie publica;Este acelasi lucru cu temperatura medie|Deficitul arata diferenta negativa dintre venituri si cheltuieli bugetare.|2
achizitii-publice|Achizitiile publice|Sunt proceduri prin care autoritatile cumpara lucrari, bunuri sau servicii|Sunt cumparaturi personale fara reguli publice;Sunt alegeri pentru primari;Sunt licente pentru jocuri video|Achizitiile publice au reguli de transparenta si concurenta.|3
anaf-spv|SPV/ANAF online|Permite comunicare fiscala electronica intre contribuabili si ANAF|Este o platforma pentru meciuri ranked;Este o banca privata de investitii;Este un sistem de vot pentru Parlament|Serviciile digitale fiscale reduc drumurile la ghiseu si documentele pe hartie.|2
semnatura-electronica|Semnatura electronica|Poate confirma identitatea si acordul intr-un document digital|Este doar o poza cu semnatura pe hartie;Functioneaza doar fara internet si fara certificate;Inlocuieste automat toate actele de stare civila|Semnatura electronica ajuta la tranzactii si documente digitale cu valoare juridica.|3
gdpr|GDPR|Reglementeaza protectia datelor personale in UE, inclusiv in Romania|Este un sistem de alegere a primarilor;Este o taxa pe jocuri video;Este o harta administrativa noua|GDPR stabileste drepturi pentru persoane si obligatii pentru operatorii de date.|2
consultare-publica|Consultarea publica|Permite cetatenilor si organizatiilor sa comenteze proiecte de decizie|Inseamna vot secret organizat zilnic;Inseamna ca Guvernul nu mai poate decide nimic;Este o sedinta privata fara anunt|Consultarea publica creste transparenta si calitatea deciziilor.|2
referendum|Referendumul|Cere vot direct al cetatenilor pe o tema supusa consultarii|Este o sedinta de guvern fara public;Este o licitatie publica;Este o hotarare judecatoreasca individuala|Referendumul poate fi national sau local, in conditiile legii.|2
bicameralism|Parlament bicameral|Inseamna ca Parlamentul are doua camere: Camera Deputatilor si Senatul|Inseamna ca exista doua guverne paralele;Inseamna ca primarii sunt alesi de doua ori;Inseamna ca justitia are doar doua instante|Bicameralismul este structura actuala a Parlamentului Romaniei.|2
ordonante-urgenta|Ordonantele de urgenta|Permit Guvernului sa reglementeze rapid in situatii motivate, cu control ulterior|Sunt mesaje private ale presedintelui;Sunt decizii ale bancilor comerciale;Sunt rezultate de sondaj fara efect juridic|OUG-urile sunt puternice si controversate tocmai pentru ca ocolesc procesul legislativ obisnuit.|4
stat-drept|Statul de drept|Inseamna ca puterea publica este limitata de lege si control institutional|Inseamna ca liderii pot ignora instantele;Inseamna ca legile se aplica doar firmelor;Inseamna ca votul nu mai conteaza|Statul de drept cere reguli previzibile, institutii independente si respectarea drepturilor.|3
societate-civila|Societatea civila|Include cetateni si organizatii care participa public in afara statului si partidelor|Este acelasi lucru cu armata;Este un departament al Guvernului;Este totalitatea judecatorilor|Societatea civila poate monitoriza, propune si critica politicile publice.|2
ong|ONG-ul|Este o organizatie neguvernamentala, de obicei cu scop civic, social sau profesional|Este o banca centrala;Este un judet nou;Este un tip de pasaport diplomatic|ONG-urile pot avea rol social, civic, caritabil sau profesional.|1
presa-independenta|Presa independenta|Informeaza publicul si poate verifica puterea prin investigatii si dezbatere|Inlocuieste complet instantele;Alege automat presedintele;Stabileste toate salariile publice|Presa libera ajuta la responsabilizarea institutiilor.|2
protest-pasnic|Protestul civic pasnic|Exprima public pozitii si nemultumiri fara violenta|Este o forma de impozitare;Este o numire in functie publica;Este o sentinta definitiva|Protestul pasnic este o forma legitima de participare intr-o democratie.|1
diaspora-vot|Votul diasporei|Permite cetatenilor romani din afara tarii sa participe la alegeri in conditiile legii|Este rezervat turistilor straini;Anuleaza voturile din tara;Se aplica doar firmelor romanesti|Diaspora a devenit un actor electoral vizibil in Romania post-1990.|2
reprezentare-proportionala|Reprezentarea proportionala|Leaga mandatele de ponderea voturilor primite de partide sau liste|Da toate mandatele castigatorului cu un singur vot in plus;Alege aleator parlamentarii;Inlocuieste partidele cu judecatori|Sistemele proportionale incearca sa reflecte mai fidel optiunile electoratului.|3
descentralizare|Descentralizarea|Mutarea unor competente si resurse mai aproape de nivelul local|Concentrarea tuturor deciziilor in capitala;Eliminarea completa a primariilor;Interzicerea bugetelor locale|Descentralizarea poate face administratia mai apropiata de comunitati.|3
cnas|Asigurarile de sanatate|Finanteaza accesul la servicii medicale prin contributii si bugete publice|Sunt un sistem de vot electronic;Sunt o taxa pentru jocuri online;Sunt un program de autostrazi|Sistemul de sanatate foloseste institutii si finantari publice, inclusiv CNAS.|2
reforma-educatie|Reforma in educatie|Inseamna schimbari de reguli, curriculum, evaluare sau finantare in sistemul scolar|Inseamna inchiderea tuturor scolilor;Inseamna mutarea instantanee a universitatilor;Este doar schimbarea culorii manualelor|Reformele educationale afecteaza elevi, profesori, examene si administrarea scolilor.|2
infrastructura-rutiera|Infrastructura rutiera|Include drumuri, autostrazi, poduri si lucrari de transport|Include doar servere de email;Este o forma de impozit local;Este o institutie electorala|Infrastructura rutiera influenteaza mobilitatea, economia si dezvoltarea regionala.|1
tranzitie-energetica|Tranzitia energetica|Trece treptat spre surse mai curate si eficienta mai buna|Inseamna oprirea permanenta a electricitatii;Inseamna folosirea exclusiva a carbunelui;Inseamna eliminarea oricarui consum industrial|Tranzitia energetica combina securitate, costuri, mediu si investitii.|3
sgr|Sistemul garantie-returnare|Incurajeaza returnarea ambalajelor printr-o garantie platita si recuperata|Este un sistem de alegeri locale;Este o moneda virtuala;Este un protocol de securitate NATO|SGR urmareste colectare mai buna si reciclare a ambalajelor.|2
roaming-ue|Roamingul in UE|Permite folosirea serviciilor mobile in UE in conditii reglementate mai favorabil|Obliga toate telefoanele sa fie produse in Romania;Elimina complet abonamentele;Blocheaza internetul mobil la granita|Regulile UE au redus costurile de roaming pentru utilizatori.|2
pandemie-alerta|Starea de alerta in pandemie|A permis masuri temporare pentru gestionarea riscurilor sanitare|A schimbat forma Parlamentului;A eliminat toate drepturile permanent;A fost un campionat national|Masurile pandemice au urmarit limitarea raspandirii si functionarea serviciilor esentiale.|2
dna|Lupta anticoruptie|Vizeaza investigarea si prevenirea abuzului de functie si mitei|Inseamna cresterea automata a taxelor;Este un sistem de ranking in jocuri;Este o metoda de construire a drumurilor|Anticoruptia tine de integritatea institutiilor si increderea publica.|3
legea-544|Accesul la informatii publice|Permite solicitarea unor informatii de interes public de la autoritati|Da acces la parolele tuturor functionarilor;Inlocuieste toate arhivele private;Este doar pentru companiile de telefonie|Transparenta permite control civic si jurnalistic asupra institutiilor.|2
digitalizare-publica|Digitalizarea administratiei|Muta servicii, registre si interactiuni publice in format electronic|Inseamna tiparirea mai multor formulare;Inseamna inchiderea internetului;Inseamna renuntarea la toate procedurile|Digitalizarea buna reduce timp, erori si dependenta de ghiseu.|2
guvernare-electronica|Guvernarea electronica|Foloseste platforme digitale pentru servicii publice si comunicare cu statul|Este un joc online cu primari;Este o moneda emisa de Parlament;Este o forma de cenzura automata|E-government inseamna servicii publice disponibile prin infrastructura digitala.|2
prezenta-vot|Prezenta la vot|Arata ponderea alegatorilor care participa efectiv la scrutin|Arata viteza internetului intr-o zi de alegeri;Inseamna numarul de primarii din tara;Este acelasi lucru cu PIB-ul|Prezenta la vot influenteaza legitimitatea politica si reprezentarea.|1
`
    ,
    numericRows: `
ue-an|In ce an a aderat Romania la Uniunea Europeana|2007|an|Romania a devenit stat membru al Uniunii Europene in 2007.|2
nato-an|In ce an a aderat Romania la NATO|2004|an|Romania a intrat in NATO in 2004.|2
denominare-zero|Cate zerouri au fost taiate la denominarea leului din 2005|4|zerouri|Denominarea a transformat 10.000 lei vechi in 1 leu nou, deci au fost taiate patru zerouri.|2
judete|Cate judete are Romania, fara municipiul Bucuresti|41|judete|Romania are 41 de judete, iar Bucurestiul are statut administrativ separat.|1
sectoare-bucuresti|Cate sectoare are municipiul Bucuresti|6|sectoare|Bucurestiul este impartit administrativ in 6 sectoare.|1
camere-parlament|Cate camere are Parlamentul Romaniei|2|camere|Parlamentul Romaniei este bicameral: Camera Deputatilor si Senatul.|1
mandat-presedinte|Cati ani dureaza mandatul presedintelui Romaniei|5|ani|Mandatul presedintelui Romaniei este de 5 ani.|2
mandat-parlament|Cati ani dureaza in mod obisnuit mandatul Parlamentului|4|ani|Mandatul parlamentar obisnuit este de 4 ani.|2
prag-electoral|Care este pragul electoral uzual pentru un partid la alegerile parlamentare|5|procente|Pragul electoral uzual pentru un partid este 5% din voturile valabil exprimate.|3
ani-vechi-leu-nou|Cati lei vechi au devenit 1 leu nou la denominare|10000|lei vechi|La denominarea din 2005, 10.000 lei vechi au devenit 1 leu nou.|2
aderare-schengen-aerian|In ce an a intrat Romania in Schengen cu frontierele aeriene si maritime|2024|an|Romania a intrat in Schengen cu frontierele aeriene si maritime in 2024.|3
varsta-vot|Care este varsta minima de vot in Romania|18|ani|Cetatenii romani pot vota de la 18 ani, daca indeplinesc conditiile legale.|1
mandat-primar|Cati ani dureaza in mod obisnuit mandatul unui primar|4|ani|Mandatul alesilor locali, inclusiv al primarilor, este in mod obisnuit de 4 ani.|1
constitutie-revizuire|In ce an a fost revizuita Constitutia Romaniei post-1991|2003|an|Constitutia din 1991 a fost revizuita prin referendumul din 2003.|3
europarlamentare-mandat|Cati ani dureaza mandatul unui europarlamentar|5|ani|Mandatul Parlamentului European este de 5 ani.|2
`
  },
  {
    category: 'it',
    prefix: 'it',
    context: 'intr-un proiect software',
    hard: true,
    rows: `
cache|Cache|Pastreaza temporar date folosite des pentru raspuns mai rapid|Sterge automat toate bugurile;Creeaza parole fara utilizator;Transforma codul in imagini|Cache-ul reduce latenta pentru date accesate frecvent, cu riscul de date invechite.|2
api|API|Defineste cum comunica doua sisteme software|Este o placa video;Este un limbaj folosit doar pentru jocuri;Este un tip de cablu HDMI|Un API expune operatii si date prin reguli clare.|1
index-db|Index de baza de date|Accelereaza cautarea datelor, cu cost de spatiu si scriere|Mareste automat fontul in browser;Opreste internetul pentru utilizatori;Sterge datele duplicate fara reguli|Indexurile ajuta interogarile, dar trebuie alese dupa tiparele reale de acces.|2
sql-injection|SQL injection|Apare cand input nesigur ajunge sa modifice interogari SQL|Este o metoda de compresie video;Este o eroare de monitor;Este o culoare CSS|Parametrizarea interogarilor este una dintre apararile principale.|3
websocket|WebSocket|Permite comunicare bidirectionala persistenta intre client si server|Este folosit doar pentru imprimante;Este un format static de imagine;Este un antivirus local|WebSocket este util pentru jocuri, chat si update-uri in timp real.|2
http-post|HTTP POST|Trimite date catre server, des pentru creare sau actiuni|Citeste exclusiv imagini;Opreste DNS-ul global;Curata cache-ul procesorului|POST este o metoda HTTP folosita frecvent pentru operatii cu efect.|1
latenta-throughput|Latenta si throughput|Latenta masoara intarzierea, throughput-ul masoara volumul procesat|Sunt doua nume pentru aceeasi culoare;Throughput-ul este parola serverului;Latenta masoara doar spatiul pe disk|Performanta trebuie evaluata prin mai multe metrici, nu doar una.|3
auth-authz|Autentificare si autorizare|Autentificarea verifica identitatea, autorizarea verifica permisiunile|Sunt mereu acelasi lucru;Autorizarea schimba parola automat;Autentificarea sterge contul|Mai intai afli cine este utilizatorul, apoi ce are voie sa faca.|3
git|Git|Pastreaza istoricul schimbarilor si ajuta colaborarea pe cod|Accelereaza placa video;Inlocuieste orice testare;Ascunde codul de propria echipa|Version control-ul permite lucru in echipa si revenire la versiuni anterioare.|1
unit-test|Test unitar|Verifica o bucata mica de logica izolata|Testeaza tot internetul;Verifica doar logo-ul;Masoara temperatura procesorului|Testele unitare dau feedback rapid pe functii sau module mici.|2
ci|Integrare continua|Ruleaza automat build-uri si teste cand codul se schimba|Controleaza iluminarea monitorului;Comprima instant toate imaginile;Este un calculator intern|CI reduce riscul de integrare tarzie si prinde erori devreme.|2
frontend-backend|Frontend si backend|Frontend-ul gestioneaza interfata, backend-ul logica si datele serverului|Frontend-ul este doar baza de date;Backend-ul este culoarea paginii;Nu exista nicio diferenta tehnica|Separarea ajuta la organizarea responsabilitatilor aplicatiei.|1
criptare-hash|Criptare si hashing|Criptarea este reversibila cu cheia, hashing-ul este gandit ca sens unic|Hashing-ul afiseaza imagini;Criptarea sterge datele permanent;Sunt mereu identice|Pentru parole se folosesc hash-uri speciale, nu criptare simpla.|3
rate-limit|Rate limiting|Limiteaza numarul de cereri intr-un interval|Mareste automat ecranul;Schimba limba aplicatiei;Sterge logurile fara urma|Rate limiting protejeaza serviciile de abuz si trafic excesiv.|2
load-balancer|Load balancer|Distribuie traficul intre mai multe instante sau servere|Compileaza TypeScript;Deseneaza iconite;Cripteaza tastatura|Load balancing-ul ajuta la disponibilitate si scalare.|3
json|JSON|Este un format text pentru date structurate|Este un codec video;Este o baza de date fizica;Este un sistem de operare|JSON este simplu de procesat in aplicatii web.|1
state|State al aplicatiei|Reprezinta datele curente care descriu ecranul sau logica|Este doar tara unde ruleaza serverul;Este un cablu de retea;Este un font special|State-ul poate include utilizatorul, scorul, filtrele sau ecranul activ.|1
race-condition|Race condition|Este un bug dependent de ordinea sau timingul operatiilor concurente|Este o cursa auto in UI;Este o eroare de culoare CSS;Este un format audio|Sincronizarea si tranzactiile pot preveni multe race condition-uri.|4
backup|Backup|Permite recuperarea datelor dupa pierdere sau defect|Mareste FPS-ul;Sterge parolele automat;Opreste actualizarile|Backup-ul conteaza doar daca restaurarea este testata periodic.|1
open-source|Open source|Codul sursa este disponibil sub conditiile unei licente|Aplicatia nu are buguri;Serverul este mereu gratuit;Codul nu poate fi modificat niciodata|Licenta stabileste ce ai voie sa faci cu codul.|2
dns|DNS|Traduce nume de domenii in adrese folosite de retea|Este un editor de poze;Este o parola pentru baze de date;Este un tip de placa audio|DNS este o piesa de baza pentru accesarea site-urilor dupa nume.|2
tls|TLS|Cripteaza conexiunea si ajuta la verificarea identitatii serverului|Este o biblioteca pentru desen 3D;Este un format de fisier audio;Mareste automat rezolutia ecranului|HTTPS foloseste TLS pentru protectia traficului web.|2
cookie-session|Cookie si sesiune|Ajuta la pastrarea identitatii sau preferintelor intre cereri|Sunt fisiere video;Sunt doar pentru baze de date SQL;Nu pot avea risc de securitate|Cookie-urile trebuie configurate atent pentru securitate si confidentialitate.|3
cors|CORS|Controleaza ce origini web pot citi raspunsuri dintr-un server|Este un compilator pentru CSS;Este un protocol de backup;Este un antivirus pentru servere|CORS este o regula de browser pentru cereri cross-origin.|3
rest|REST|Organizeaza API-uri in jurul resurselor si metodelor HTTP|Este un sistem de operare;Este o placa de retea;Este un mod de randare video|REST este un stil comun pentru servicii web.|2
graphql|GraphQL|Permite clientului sa ceara explicit campurile de date necesare|Este o baza de date obligatorie;Este un firewall fizic;Este un format de imagine|GraphQL poate reduce overfetching-ul, dar cere schema si caching atent.|3
queue|Coada de mesaje|Decupleaza producatorii de consumatori si proceseaza lucruri asincron|Este o lista de culori CSS;Este un tip de monitor;Este un fisier de font|Queues ajuta la joburi lente, retry si stabilitate sub trafic.|3
cron|Cron job|Ruleaza sarcini programate la intervale sau momente stabilite|Este un controller de joc;Este o metoda de criptare pentru parole;Este un format de imagine|Cron este util pentru rapoarte, curatare sau sincronizari periodice.|1
container|Container|Impacheteaza aplicatia cu dependintele ei intr-un mediu reproductibil|Este o masina fizica obligatorie;Este un fisier Excel;Este un limbaj pentru design|Containerele reduc diferentele dintre medii.|2
vm|Masina virtuala|Emuleaza un sistem complet peste hardware-ul gazda|Este doar o functie CSS;Este un tip de cookie;Este un protocol de chat|VM-urile izoleaza sisteme intregi, cu mai mult overhead decat containerele.|3
cdn|CDN|Livreaza continut din noduri apropiate de utilizatori|Este un sistem de vot online;Este un compilator JavaScript;Este o parola temporara|CDN-ul reduce latenta si descarca traficul de pe origin server.|2
xss|XSS|Permite injectarea de script in pagina vazuta de utilizator|Este o eroare de hard disk;Este o metoda de backup;Este un tip de cablu de retea|Escaparea outputului si politicile CSP reduc riscul de XSS.|3
csrf|CSRF|Forteaza browserul unui utilizator autentificat sa faca o actiune nedorita|Este un format de iconite;Este un index de baza de date;Este o metoda de compresie|Token-urile CSRF si SameSite ajuta la aparare.|4
oauth2|OAuth2|Permite autorizarea accesului fara partajarea parolei cu aplicatia terta|Este o metoda de desenare SVG;Este un protocol pentru imprimante;Este o parola implicita|OAuth2 este folosit des pentru login sau acces delegat prin provideri.|3
jwt|JWT|Este un token semnat care poate transporta claim-uri intre sisteme|Este o baza de date relationala;Este un algoritm de sortare;Este un fisier video|JWT-urile trebuie validate corect si expirate rezonabil.|3
paginare|Paginare|Imparte rezultate mari in bucati mai mici|Sterge automat datele vechi;Cripteaza parolele;Inlocuieste toate filtrele|Paginarea reduce incarcarea serverului si timpul de raspuns.|2
idempotenta|Idempotenta|Aceeasi cerere repetata produce acelasi efect final|Cererea devine mai lenta de fiecare data;Serverul raspunde cu alta schema aleator;Datele se sterg la refresh|Idempotenta este importanta pentru retry-uri sigure.|4
normalizare-db|Normalizare in baze de date|Reduce redundanta prin structurarea datelor in tabele relationate|Copiaza aceleasi date peste tot;Sterge cheile primare;Schimba automat limba datelor|Normalizarea ajuta consistenta, dar poate necesita join-uri.|3
tranzactie|Tranzactie de baza de date|Grupeaza operatii astfel incat sa fie aplicate complet sau deloc|Este o culoare a butonului;Este un fisier de configurare;Este un tip de monitor|Tranzactiile protejeaza datele cand apar erori la mijloc.|3
acid|ACID|Descrie atomicitate, consistenta, izolare si durabilitate|Este o librarie de animatii;Este o parola de root;Este un codec audio|ACID este un set de proprietati pentru tranzactii fiabile.|4
deadlock|Deadlock|Apare cand procesele se blocheaza asteptand resurse tinute reciproc|Este o eroare de ortografie;Este un tip de layout;Este o metoda de caching|Ordinea lock-urilor si timeout-urile pot reduce deadlock-urile.|4
optimistic-locking|Optimistic locking|Detecteaza conflictele la salvare fara a bloca agresiv dinainte|Blocheaza permanent tot tabelul;Ignora orice conflict;Sterge randurile concurente|Este util cand conflictele sunt rare, dar trebuie detectate.|4
logs|Loguri|Inregistreaza evenimente utile pentru depanare si audit|Sunt imagini decorative;Sunt obligatoriu parole in clar;Sunt fisiere fara valoare operationala|Logurile bune ajuta la intelegerea erorilor si comportamentului in productie.|1
monitoring|Monitoring|Urmareste metrici si alerte pentru sanatatea sistemului|Schimba tema aplicatiei;Compileaza codul mai frumos;Inlocuieste complet testele|Monitoring-ul arata cand un sistem se degradeaza sau cade.|2
scalare-orizontala|Scalare orizontala|Adauga mai multe instante pentru a prelua trafic mai mare|Cumpara un monitor mai lat;Creste doar frecventa procesorului;Sterge utilizatori vechi|Scalarea orizontala cere coordonare, load balancing si statelessness unde se poate.|3
scalare-verticala|Scalare verticala|Mareste resursele unei singure masini sau instante|Adauga multe servere identice;Schimba doar culoarea dashboardului;Inlocuieste toate API-urile cu email|Scalarea verticala este simpla, dar are limite fizice si de cost.|2
memory-leak|Memory leak|Memoria ramane ocupata inutil si creste in timp|Este o scurgere fizica de curent;Este un tip de font;Este o eroare de DNS|Leak-urile pot duce la incetinire sau crash dupa rulare indelungata.|3
garbage-collection|Garbage collection|Elibereaza automat memorie care nu mai este referentiata|Sterge fisierele din cosul de gunoi al OS;Face backup la baze de date;Controleaza firewall-ul|GC reduce munca manuala, dar poate avea pauze sau costuri.|3
dependency-injection|Dependency injection|Livreaza dependinte din exterior pentru cod mai testabil si flexibil|Ascunde toate importurile in comentarii;Instaleaza pachete fara versiuni;Sterge configuratia mediului|Injectarea dependentelor reduce cuplarea si ajuta testarea.|3
feature-flag|Feature flag|Activeaza sau dezactiveaza functionalitati fara deploy nou|Este o pictograma in meniu;Este un fisier audio;Este o parola temporara|Feature flag-urile ajuta la rollout gradual si rollback rapid.|2
`
    ,
    numericRows: `
ipv6-octeti|Cati octeti are o adresa IPv6|16|octeti|O adresa IPv6 are 128 de biti, adica 16 octeti.|3
http-redirect|Ce cod HTTP indica frecvent un redirect permanent "Moved Permanently"|301|cod HTTP|HTTP 301 semnaleaza in mod clasic o redirectionare permanenta.|3
http-rate-limit|Ce cod HTTP este folosit frecvent pentru "Too Many Requests"|429|cod HTTP|HTTP 429 indica faptul ca un client a trimis prea multe cereri intr-un interval.|4
https-port|Care este portul standard pentru HTTPS|443|port|HTTPS foloseste in mod standard portul 443.|2
postgres-port|Care este portul implicit pentru PostgreSQL|5432|port|PostgreSQL asculta implicit pe portul 5432, desi poate fi configurat altfel.|3
redis-port|Care este portul implicit pentru Redis|6379|port|Redis foloseste implicit portul 6379.|3
ipv4-biti|Cati biti are o adresa IPv4|32|biti|O adresa IPv4 are 32 de biti.|2
ipv6-biti|Cati biti are o adresa IPv6|128|biti|O adresa IPv6 are 128 de biti.|3
sha256-biti|Cati biti are digest-ul SHA-256|256|biti|SHA-256 produce un digest de 256 de biti.|4
cidr-24|Cate adrese IPv4 contine teoretic un subnet /24|256|adrese|Un subnet IPv4 /24 are 2^(32-24), adica 256 de adrese totale.|4
cidr-64-ipv6|Cati biti raman pentru host-uri intr-un prefix IPv6 /64|64|biti|Un prefix IPv6 /64 lasa 64 de biti pentru partea de interfata/host.|4
status-created|Ce cod HTTP indica frecvent "Created"|201|cod HTTP|HTTP 201 este folosit des pentru resurse create cu succes.|2
status-unauthorized|Ce cod HTTP indica frecvent "Unauthorized"|401|cod HTTP|HTTP 401 indica lipsa autentificarii valide.|2
status-forbidden|Ce cod HTTP indica frecvent "Forbidden"|403|cod HTTP|HTTP 403 indica acces interzis, chiar daca identitatea poate fi cunoscuta.|2
tcp-udp-layers|La ce layer OSI se discuta de obicei TCP si UDP|4|layer|TCP si UDP sunt protocoale de transport, asociate layerului 4 in modelul OSI.|3
bcrypt-cost|Daca parametrul de cost bcrypt creste cu 1, de cate ori creste aproximativ munca de hashing|2|ori|La bcrypt, fiecare crestere cu 1 a costului dubleaza aproximativ munca necesara.|4
`
  },
  {
    category: 'gaming',
    prefix: 'gm',
    context: 'in gaming',
    hard: true,
    rows: `
balance|Balance|Ajusteaza regulile astfel incat strategiile sa fie relativ corecte|Sterge harta jocului;Creste luminozitatea monitorului;Reduce sunetul la zero|Balance-ul evita dominatia nedreapta a unei arme, clase sau strategii.|2
meta|Meta|Reprezinta strategiile considerate eficiente la un moment dat|Este meniul de pauza;Este volumul muzicii;Este numele placii video|Meta-ul se schimba prin patch-uri, descoperiri si stiluri de joc.|2
aggro|Aggro|Descrie atentia sau tinta unui inamic controlat de joc|Este rezolutia texturilor;Este viteza ventilatorului;Este un controller special|Gestionarea aggro-ului conteaza mult in RPG-uri si jocuri de echipa.|2
cooldown|Cooldown|Este timpul de asteptare pana refolosesti o abilitate|Este o salvare corupta;Este o eroare de retea;Este o culoare de UI|Cooldown-ul limiteaza frecventa abilitatilor puternice.|1
dps|DPS|Inseamna damage per second, adica damage produs pe secunda|Inseamna distance per server;Inseamna display pixel size;Inseamna daily player sync|DPS-ul ajuta la compararea potentialului ofensiv.|1
tank|Tank|Absoarbe damage si protejeaza echipa|Vinde iteme rare;Schimba harta;Reduce ping-ul tuturor|Tank-ul foloseste rezistenta si control pentru a tine amenintarile departe de aliati.|1
support|Support|Ajuta echipa prin vindecare, control sau utilitate|Joaca obligatoriu singur;Creste temperatura GPU;Sterge scorul adversarului|Support-ul poate decide lupte fara sa fie sursa principala de damage.|1
procedural|Generare procedurala|Creeaza continut algoritmic dupa reguli|Inseamna continut desenat doar manual;Este o eroare la login;Este un mod fara sunet|Harti, camere sau iteme pot fi generate procedural.|3
permadeath|Permadeath|Pierde permanent personajul sau run-ul la moarte|Ofera invulnerabilitate permanenta;Da un bonus de viteza;Schimba filtrul grafic|Permadeath-ul creste miza deciziilor si tensiunea run-ului.|2
mmr|MMR|Estimeaza nivelul jucatorului pentru meciuri mai echilibrate|Mareste textura armelor;Alege muzica din meniu;Schimba moneda jocului|MMR-ul sta la baza matchmaking-ului competitiv.|2
ping|Ping|Arata intarzierea conexiunii pana la server si inapoi|Numara skin-urile;Arata nivelul personajului;Masoara marimea hartii|Ping-ul mare poate face jocul online sa raspunda tarziu.|1
hitbox-hurtbox|Hitbox si hurtbox|Hitbox-ul loveste, hurtbox-ul poate fi lovit|Sunt tipuri de monitoare;Sunt parole de server;Hurtbox-ul este meniul audio|Separarea zonelor de lovire face combat-ul mai clar si mai corect.|3
patch|Patch|Actualizeaza jocul pentru buguri, balance sau continut|Este un cablu HDMI;Este o harta printata;Este o parola de admin|Patch-urile pot schimba meta-ul si experienta de joc.|1
early-access|Early access|Face jocul disponibil public inainte de forma finala|Inseamna joc fara meniu;Inseamna joc imposibil de actualizat;Inseamna joc doar offline|Early access-ul aduna feedback, dar poate veni cu buguri sau continut incomplet.|2
loot-box|Loot box|Ofera recompense aleatorii, de obicei iteme virtuale|Este un monitor special;Este o eroare de conexiune;Este salvare manuala|Loot box-urile sunt discutate din cauza aleatoriului si monetizarii.|2
season-pass|Season pass|Promite acces la continut sau recompense pe o perioada|Garanteaza ping mai mic;Trimite un controller fizic;Sterge reclamele din internet|Season pass-ul este legat de continut sezonier sau DLC.|2
speedrun-category|Categorie de speedrun|Defineste regulile dupa care se masoara un run|Este o placa audio;Este un tip de ban;Este un server privat|Any%, 100% sau glitchless sunt exemple de categorii.|2
rng|RNG|Inseamna Random Number Generator si produce rezultate aleatorii|Inseamna Rapid Network Gaming;Inseamna Render Noise Grid;Inseamna Ranked New Game|RNG-ul influenteaza drop-uri, crit-uri sau generarea lumii.|1
crafting|Crafting|Creeaza obiecte din resurse sau materiale|Schimba serverul DNS;Este chat vocal;Este un mod fara obiective|Crafting-ul transforma colectarea in progres si alegeri.|1
difficulty-scaling|Difficulty scaling|Ajusteaza dificultatea dupa progres sau performanta|Micsoreaza ecranul;Schimba limba jocului;Sterge salvarile|Scaling-ul tine provocarea relevanta pe masura ce jucatorul avanseaza.|3
fog-of-war|Fog of war|Ascunde informatii despre zone nevazute ale hartii|Este ceata decorativa obligatorie;Este un bug de sunet;Este o limita de FPS|Fog of war creeaza incertitudine si importanta pentru scouting.|2
line-of-sight|Line of sight|Stabileste ce poate vedea sau lovi o unitate/personaj|Este linia de credit a studioului;Este chatul global;Este o lista de prieteni|Line of sight controleaza informatie, stealth si pozitionare.|2
crowd-control|Crowd control|Limiteaza miscarea sau actiunile adversarilor|Creste numarul spectatorilor;Schimba textura multimii;Adauga NPC-uri civile|Stun, slow si silence sunt exemple comune de crowd control.|2
aoe|AoE|Inseamna efect pe zona, care loveste mai multe tinte intr-un spatiu|Inseamna Always Online Economy;Inseamna Audio Over Ethernet;Inseamna Aim On Enemy|AoE-ul este valoros contra grupurilor, dar cere pozitionare buna.|1
dot|DoT|Inseamna damage over time, damage aplicat treptat|Inseamna download on turn;Inseamna display object texture;Inseamna duel over team|DoT-ul pune presiune continua si poate forta resurse defensive.|1
hot|HoT|Inseamna healing over time, vindecare aplicata treptat|Inseamna high output texture;Inseamna hold on target;Inseamna hub of trophies|HoT-ul stabilizeaza un aliat pe durata mai lunga.|2
buff|Buff|Efect pozitiv temporar sau permanent asupra unui personaj|Este o penalizare obligatorie;Este o eroare de animatie;Este un fisier de salvare|Buff-urile cresc statistici, viteza, damage sau alte avantaje.|1
debuff|Debuff|Efect negativ aplicat unui adversar sau personaj|Este bonus de experienta;Este un controller nou;Este o metoda de plata|Debuff-urile reduc puterea, viteza sau optiunile tintei.|1
kiting|Kiting|Lovesti sau atragi adversarul pastrand distanta sigura|Stai nemiscat langa inamic;Dezinstalezi jocul in lupta;Creste automat rezolutia|Kiting-ul cere miscare, timing si control al distantei.|3
burst-damage|Burst damage|Produce mult damage intr-o fereastra scurta|Vindeca lent pe termen lung;Construieste baze;Reduce latenta serverului|Burst-ul poate elimina rapid o tinta daca defensiva lipseste.|2
map-control|Map control|Controlezi zone importante pentru informatie si obiective|Schimbi culoarea hartii;Stergi mini-map-ul;Maresti volumul hartii|Map control-ul ofera rute, viziune si presiune strategica.|3
objective-play|Objective play|Prioritizeaza obiectivele care castiga meciul, nu doar kill-uri|Joaca doar pentru cosmetice;Ignora complet conditiile de victorie;Sta doar in meniu|Obiectivele decid multe jocuri competitive chiar cu mai putine eliminari.|2
rollback-netcode|Rollback netcode|Prezice inputuri si corecteaza rapid starea pentru joc online fluid|Trimite toate cadrele prin email;Blocheaza jocul pana raspunde serverul;Este doar un filtru grafic|Rollback-ul este apreciat in fighting games pentru raspuns online mai bun.|4
input-lag|Input lag|Este intarzierea dintre comanda jucatorului si reactia pe ecran|Este o reducere de pret;Este un tip de quest;Este numarul de skin-uri|Input lag-ul mare afecteaza precizia in jocuri rapide.|2
frame-data|Frame data|Descrie timingul miscarilor in cadre, inclusiv start-up si recovery|Este lista de poze din galerie;Este un fisier de cont;Este o masura a volumului|Frame data este importanta in fighting games si jocuri competitive precise.|4
iframes|I-frames|Sunt cadre de invulnerabilitate temporara|Sunt rame pentru poze in meniu;Sunt reclame video;Sunt fisiere de configurare|I-frame-urile permit evitarea damage-ului prin timing corect.|3
parry|Parry|Blocheaza sau deviaza un atac prin timing precis|Este vanzarea unui item;Este schimbarea serverului;Este modul foto|Parry-ul rasplateste reactia si cunoasterea pattern-urilor.|3
stamina|Stamina|Limiteaza actiuni precum sprint, atac sau eschiva|Este moneda premium;Este numele serverului;Este lista de prieteni|Stamina forteaza decizii despre ritm si risc.|2
checkpoint|Checkpoint|Salveaza progresul intr-un punct de revenire|Este un tip de microfon;Este o arma rara;Este setarea de luminozitate|Checkpoint-urile reduc frustrarea si structureaza nivelul.|1
softlock|Softlock|Blocheaza progresul fara crash, lasand jocul intr-o stare imposibila|Este un bonus de viteza;Este un final secret;Este o setare de sunet|Softlock-urile sunt grave pentru ca jucatorul ramane prins fara solutie evidenta.|4
exploit|Exploit|Foloseste o eroare sau mecanica pentru avantaj neintentionat|Este tutorialul oficial;Este o optiune de accesibilitate;Este o melodie din soundtrack|Exploit-urile pot strica balance-ul sau economia jocului.|3
spawn-camping|Spawn camping|Ataci jucatori imediat dupa aparitia lor pe harta|Construiesti baze decorative;Alegi serverul cel mai apropiat;Colectezi resurse pasnic|Spawn camping-ul este frustrant si deseori limitat prin design.|2
matchmaking|Matchmaking|Potriveste jucatori in meciuri dupa reguli precum nivel sau regiune|Deseneaza harti;Creeaza skin-uri;Schimba engine-ul jocului|Matchmaking-ul bun reduce meciurile dezechilibrate.|2
skill-tree|Skill tree|Organizeaza progresul personajului in alegeri de abilitati|Este un copac decorativ;Este un chat de clan;Este o setare de retea|Skill tree-ul creeaza build-uri si identitate de joc.|2
economy-sink|Economy sink|Scoate resurse sau moneda din economia jocului|Genereaza moneda infinita;Sterge conturi inactive;Creste doar grafica|Economy sink-urile controleaza inflatia in economii virtuale.|3
grind|Grind|Repeti activitati pentru progres, resurse sau nivel|Este un mod fara obiective;Este o eroare de server;Este schimbarea limbii|Grind-ul poate fi satisfacator sau obositor, dupa ritm si recompensa.|2
tutorializare|Tutorializare|Invata jucatorul mecanici prin explicatii sau situatii controlate|Ascunde toate controalele;Sterge obiectivele;Creste ping-ul|Tutorializarea buna reduce frictiunea fara sa intrerupa excesiv jocul.|2
quest-design|Quest design|Structureaza obiective, pasi, recompense si context pentru misiuni|Este doar alegerea fontului;Este un patch de securitate;Este o eroare de controller|Quest design-ul bun clarifica scopul si mentine interesul.|2
sandbox|Sandbox|Ofera libertate mare de explorare si interactiune cu sisteme|Este un coridor complet liniar;Este o cutie fizica obligatorie;Este un tip de abonament|Sandbox-ul pune accent pe alegeri emergente ale jucatorului.|2
roguelite|Roguelite|Combina run-uri repetate cu progresie persistenta intre incercari|Este joc fara moarte;Este doar un filtru retro;Este un tip de server privat|Roguelite-ul pastreaza riscul run-ului, dar ofera progres pe termen lung.|3
`
    ,
    numericRows: `
frame-ms-60|Cate milisecunde dureaza aproximativ un cadru la 60 FPS|16.67|ms|La 60 FPS, un cadru are aproximativ 1000/60 = 16,67 ms.|4
frame-ms-120|Cate milisecunde dureaza aproximativ un cadru la 120 FPS|8.33|ms|La 120 FPS, bugetul pe cadru este aproximativ 8,33 ms.|4
rollback-window|Cate cadre reprezinta o fereastra de rollback de 100 ms la 60 FPS|6|cadre|100 ms inseamna aproximativ 6 cadre la 60 FPS.|5
fighting-active-plus-recovery|Daca un atac are 7 cadre start-up, 3 active si 18 recovery, cate cadre dureaza total|28|cadre|Durata totala este 7 + 3 + 18 = 28 de cadre.|4
moba-lanes|Cate lane-uri principale are o harta MOBA clasica|3|lane-uri|Harta MOBA clasica are top, mid si bot, deci 3 lane-uri principale.|2
speedrun-any|Cate procente de completare cere categoria speedrun Any% ca minim conceptual|0|procente|Any% cere doar terminarea jocului, nu un procent minim de completare peste zero.|4
crit-expected|La 25% sansa de crit, cam cate crit-uri astepti statistic in 40 de lovituri|10|crit-uri|Valoarea asteptata este 0,25 x 40 = 10 crit-uri.|4
dps-window|Daca faci 1800 damage in 12 secunde, care este DPS-ul mediu|150|DPS|DPS-ul mediu este damage total impartit la durata: 1800/12 = 150.|3
dot-total|Un DoT face 18 damage pe tick timp de 7 tick-uri. Cat damage total produce|126|damage|Damage-ul total este 18 x 7 = 126.|3
armor-reduction|Daca o reducere de damage este 35%, cati damage trec dintr-o lovitura de 200|130|damage|Dupa reducere trece 65% din 200, adica 130 damage.|4
cooldown-casts|Cate folosiri incap in 90 secunde pentru o abilitate folosita imediat la start si apoi la cooldown de 30 secunde|4|folosiri|Folosirile sunt la 0, 30, 60 si 90 secunde.|4
drop-rate|La drop rate de 2%, cate drop-uri astepti statistic in 250 de incercari|5|drop-uri|Valoarea asteptata este 0,02 x 250 = 5 drop-uri.|4
elo-difference|In modelul Elo clasic, ce diferenta de rating da aproximativ sanse 10 la 1 pentru jucatorul mai bun|400|puncte|O diferenta de 400 Elo inseamna aproximativ un raport de sanse 10:1.|5
card-deck|Cate carti are un pachet standard de carti fara jokeri|52|carti|Un pachet standard fara jokeri are 52 de carti.|1
d20-advantage|Cu advantage pe d20, cate zaruri arunci inainte sa pastrezi rezultatul mai mare|2|zaruri|Advantage presupune doua aruncari de d20 si pastrarea rezultatului mai mare.|3
`
  }
]

function parseRows(rows) {
  return rows
    .trim()
    .split('\n')
    .map((line) => {
      const [key, term, correct, wrongText, explanation, difficultyText] = line.split('|')
      if (!key || !term || !correct || !wrongText || !explanation || !difficultyText) {
        throw new Error(`Rand invalid: ${line}`)
      }

      return {
        key,
        term,
        correct,
        wrong: wrongText.split(';').map((item) => item.trim()),
        explanation,
        difficulty: Number(difficultyText)
      }
    })
}

function parseNumericRows(rows) {
  return rows
    .trim()
    .split('\n')
    .map((line) => {
      const [key, prompt, answerText, unit, explanation, difficultyText] = line.split('|')
      if (!key || !prompt || !answerText || !explanation || !difficultyText) {
        throw new Error(`Rand numeric invalid: ${line}`)
      }

      return {
        key,
        prompt,
        answer: Number(answerText),
        unit: unit || undefined,
        explanation,
        difficulty: Number(difficultyText)
      }
    })
}

function hash(text) {
  let value = 2166136261
  for (const char of text) {
    value ^= char.charCodeAt(0)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

function shuffle(items, seed) {
  const copy = [...items]
  let state = seed || 1
  for (let index = copy.length - 1; index > 0; index -= 1) {
    state = Math.imul(state ^ (state >>> 15), 2246822507) >>> 0
    const swapIndex = state % (index + 1)
    const current = copy[index]
    copy[index] = copy[swapIndex]
    copy[swapIndex] = current
  }
  return copy
}

function buildOptions(item, seed, distractorPool = item.wrong) {
  const preferredWrong = [...new Set(distractorPool)].filter((option) => option !== item.correct)
  const fallbackWrong = [...new Set([...preferredWrong, ...item.wrong])].filter((option) => option !== item.correct)
  const sourceWrong = preferredWrong.length >= 3 ? preferredWrong : fallbackWrong
  const wrong = shuffle(sourceWrong, seed).slice(0, 3)
  const options = shuffle([item.correct, ...wrong], seed ^ 0x9e3779b9)
  return {
    options,
    correctIndex: options.indexOf(item.correct)
  }
}

function difficultyFor(spec, item) {
  return spec.hard ? Math.min(5, Math.max(3, item.difficulty + 1)) : item.difficulty
}

function distractorsFor(spec, concepts, concept) {
  if (!spec.hard) return concept.wrong
  return concepts
    .filter((candidate) => candidate.key !== concept.key)
    .map((candidate) => candidate.correct)
}

function createQuestions(spec) {
  const concepts = parseRows(spec.rows)
  const numericQuestions = createNumericQuestions(spec)
  const choiceTarget = targetPerCategory - numericQuestions.length
  const choiceTemplates = spec.hard ? hardChoiceTemplates : templates
  const required = concepts.length * choiceTemplates.length
  if (required < choiceTarget) {
    throw new Error(`${spec.category} are doar ${required} combinatii choice.`)
  }

  const choiceQuestions = Array.from({ length: choiceTarget }, (_, index) => {
    const concept = concepts[index % concepts.length]
    const template = choiceTemplates[Math.floor(index / concepts.length) % choiceTemplates.length]
    const seed = hash(`${spec.category}:${concept.key}:${index}`)
    const prompt = template(spec.context, concept)
    const { options, correctIndex } = buildOptions(concept, seed, distractorsFor(spec, concepts, concept))

    return {
      id: `gen-${spec.prefix}-${String(index + 1).padStart(4, '0')}-${concept.key}`,
      category: spec.category,
      kind: 'choice',
      prompt,
      options,
      correctIndex,
      explanation: concept.explanation,
      difficulty: difficultyFor(spec, concept)
    }
  })

  return [...numericQuestions, ...choiceQuestions]
}

function createNumericQuestions(spec) {
  const numericRows = parseNumericRows(spec.numericRows)
  const selectedNumericTemplates = spec.hard ? hardNumericTemplates : numericTemplates
  return numericRows.flatMap((row, rowIndex) =>
    selectedNumericTemplates.map((template, templateIndex) => ({
      id: `num-${spec.prefix}-${String(rowIndex + 1).padStart(2, '0')}-${String(templateIndex + 1).padStart(2, '0')}-${row.key}`,
      category: spec.category,
      kind: 'numeric',
      prompt: template(spec.context, row),
      options: [],
      correctIndex: 0,
      numericAnswer: row.answer,
      unit: row.unit,
      explanation: row.explanation,
      difficulty: difficultyFor(spec, row)
    }))
  )
}

const questions = specs.flatMap(createQuestions)
const bannedPatterns = [/in ce an/i, /cine a lansat/i, /cine a publicat/i, /publisher/i]

for (const question of questions) {
  if (question.options.length !== 4 || new Set(question.options).size !== 4) {
    if (question.kind !== 'numeric') throw new Error(`Optiuni invalide pentru ${question.id}`)
  }
  if (question.kind === 'numeric' && typeof question.numericAnswer !== 'number') {
    throw new Error(`Raspuns numeric lipsa pentru ${question.id}`)
  }
  if (question.correctIndex < 0 || question.correctIndex > 3) {
    throw new Error(`Index corect invalid pentru ${question.id}`)
  }
  if (question.kind === 'choice' && bannedPatterns.some((pattern) => pattern.test(question.prompt))) {
    throw new Error(`Prompt repetitiv detectat: ${question.prompt}`)
  }
}

const counts = Object.fromEntries(specs.map((spec) => [spec.category, 0]))
for (const question of questions) {
  counts[question.category] += 1
}

for (const [category, count] of Object.entries(counts)) {
  if (count !== targetPerCategory) {
    throw new Error(`${category} are ${count} intrebari, asteptat ${targetPerCategory}.`)
  }
}

const file = `import type { Question } from '@conquizitdor/shared'

// Generated conceptual/scenario Romanian questions.
// Regenerate with: npm run generate-questions

const generatedQuestionsJson = ${JSON.stringify(JSON.stringify(questions))}

export const generatedQuestions = JSON.parse(generatedQuestionsJson) as Question[]
`

fs.mkdirSync(path.dirname(outputFile), { recursive: true })
fs.writeFileSync(outputFile, file)

console.log(`Generated ${questions.length} questions in ${outputFile}`)
for (const [category, count] of Object.entries(counts)) {
  console.log(`${category}: ${count}`)
}
