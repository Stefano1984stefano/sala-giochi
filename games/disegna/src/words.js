// Per tema: [facili, medie, difficili]. Le difficili valgono il doppio.
const s = (text) => text.split(',').map((w) => w.trim()).filter(Boolean);
export const THEMES = {
  animali: [
    s('gatto,cane,pesce,mucca,maiale,papera,topo,coniglio,pecora,cavallo,leone,serpente,rana,farfalla,ape,ragno,elefante,giraffa,pinguino,balena,tartaruga,uccello,lumaca,orso'),
    s('canguro,zebra,cammello,delfino,squalo,polpo,granchio,coccodrillo,scimmia,tigre,lupo,volpe,gufo,aquila,riccio,koala,medusa,pappagallo,scoiattolo,pipistrello,gallo,foca,cigno,formica'),
    s('camaleonte,fenicottero,pavone,ornitorinco,bradipo,istrice,narvalo,libellula,cavalluccio marino,stella marina,rinoceronte,ippopotamo,struzzo,castoro,talpa,lucciola,scorpione,picchio'),
  ],
  cibo: [
    s('mela,banana,uovo,pizza,gelato,torta,pane,carota,ciliegia,fragola,uva,limone,biscotto,caramella,formaggio,pera,fungo,anguria,panino,latte,miele,zucca'),
    s('ananas,pomodoro,spaghetti,popcorn,cioccolato,ciambella,lecca lecca,peperone,cipolla,melanzana,broccolo,pannocchia,crostata,frittata,hamburger,patatine,cornetto,avocado,noce,kiwi'),
    s('lasagne,tiramisu,arancino,carciofo,finocchio,melograno,zucchero filato,spremuta,polpette,ravioli,colazione,merenda,grattugia,cannolo,sushi,minestrone,castagna,liquirizia'),
  ],
  casa: [
    s('casa,porta,finestra,letto,sedia,tavolo,lampada,chiave,libro,matita,tazza,piatto,forchetta,cucchiaio,orologio,telefono,specchio,scala,ombrello,scarpa,cappello,calzino'),
    s('forbici,martello,spazzolino,sapone,zaino,occhiali,guanto,maglietta,pantaloni,televisore,computer,frigorifero,doccia,cuscino,candela,pentola,scopa,divano,armadio,cestino,busta,vaso'),
    s('lavatrice,aspirapolvere,caffettiera,ventilatore,termometro,cacciavite,annaffiatoio,molletta,interruttore,rubinetto,caminetto,citofono,cavatappi,asciugacapelli,calendario,telecomando,portafoglio,gruccia'),
  ],
  natura: [
    s('sole,luna,stella,nuvola,pioggia,albero,fiore,montagna,mare,foglia,fiume,fuoco,neve,erba,isola,sasso'),
    s('arcobaleno,fulmine,vulcano,cactus,palma,girasole,deserto,cascata,grotta,onda,pupazzo di neve,ghiacciaio,bosco,tramonto,pozzanghera,radice'),
    s('tornado,eclissi,valanga,terremoto,aurora boreale,stalattite,oasi,barriera corallina,nebbia,rugiada,marea,costellazione,geyser,palude'),
  ],
  mezzi: [
    s('auto,treno,aereo,nave,barca,bicicletta,moto,razzo,camion,autobus,ruota,semaforo,strada,taxi'),
    s('elicottero,mongolfiera,sottomarino,trattore,ambulanza,monopattino,camion dei pompieri,ruspa,funivia,canoa,slitta,disco volante,paracadute,carrozza'),
    s('betoniera,carro attrezzi,deltaplano,aliscafo,risciò,seggiovia,rimorchio,casello,ancora,elica,locomotiva,hovercraft,parcheggio,passaggio a livello'),
  ],
  giochi: [
    s('palla,aquilone,robot,dado,altalena,scivolo,bambola,trottola,palloncino,regalo,chitarra,tamburo,carte,racchetta'),
    s('violino,pianoforte,tromba,microfono,cuffie,canestro,porta da calcio,sci,pattini,skateboard,yo yo,puzzle,birilli,amaca,tenda,pennello'),
    s('nascondino,moscacieca,tiro alla fune,campana,scacchi,arrampicata,surf,scherma,karaoke,videogioco,montagne russe,giostra,trampolino,caccia al tesoro'),
  ],
  fantasia: [
    s('fantasma,drago,re,regina,strega,mago,castello,corona,spada,cuore,alieno,mostro,angelo,tesoro'),
    s('unicorno,sirena,pirata,cavaliere,vampiro,mummia,gigante,fata,scudo,mappa,bacchetta magica,pozione,astronauta,pagliaccio,zombie,genio della lampada'),
    s('lupo mannaro,tappeto volante,sfera di cristallo,macchina del tempo,fenice,centauro,ciclope,scheletro,supereroe,invisibile,labirinto,incantesimo,folletto,babbo natale'),
  ],
  persone: [
    s('bambino,nonno,occhio,naso,bocca,mano,piede,dente,barba,orecchio,cuoco,dottore,maestra,ballerina'),
    s('pompiere,calciatore,nuotatore,poliziotto,contadino,pescatore,pittore,cantante,parrucchiere,dentista,postino,muratore,baffi,treccia'),
    s('giardiniere,idraulico,direttore d\'orchestra,giocoliere,domatore,vigile,sub,scienziato,fotografo,influencer,arbitro,sarto,sonnambulo,gemelli'),
  ],
  azioni: [
    s('dormire,mangiare,correre,saltare,nuotare,piangere,ridere,leggere,bere,cantare'),
    s('volare,ballare,pescare,sciare,cucinare,dipingere,starnutire,sbadigliare,scavare,arrampicarsi,litigare,abbracciare'),
    s('russare,scivolare,fare i compiti,perdere il treno,fare la spesa,avere freddo,aver paura,compleanno,trasloco,vacanza,silenzio,sogno'),
  ],
};
export const WORDS = Object.values(THEMES).flat(2);

/** Parole scritte dal padrone di casa, separate da virgole o righe. */
export const parseFamily = (text) => [...new Set(String(text ?? '').split(/[,;\n]/)
  .map((w) => w.replace(/[^\p{L}\p{N}' ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24))
  .filter((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length >= 2))].slice(0, 100);
