(async () => {
  const canvas = document.getElementById('escena');
  const ayuda = document.getElementById('ayuda');
  const textoCita = document.getElementById('cita');

  let THREE, renderer;
  try {
    // import() dinámico: funciona también al abrir index.html directamente desde el disco.
    THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (error) {
    console.error(error);
    ayuda.textContent = 'No se pudo cargar el 3D. Revisa tu conexión a internet y que el navegador soporte WebGL.';
    return;
  }

  const ANCHO = 2.2;
  const ALTO = 3.3;
  const GROSOR = 0.025;
  const TOTAL_CARTAS = 36;
  const Z_MOSTRADA = 3;
  const DURACION = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.15 : 1;

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camara.position.z = 10;

  escena.add(new THREE.AmbientLight(0xffffff, 2));
  const luz = new THREE.DirectionalLight(0xffffff, 1.2);
  luz.position.set(-3, 5, 6);
  escena.add(luz);

  function crearTextura(dibujar) {
    const lienzo = document.createElement('canvas');
    lienzo.width = 660;
    lienzo.height = 990;
    dibujar(lienzo.getContext('2d'), lienzo.width, lienzo.height);
    const textura = new THREE.CanvasTexture(lienzo);
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return textura;
  }

  function marco(ctx, x, y, w, h, color, grosor) {
    ctx.strokeStyle = color;
    ctx.lineWidth = grosor;
    ctx.strokeRect(x, y, w, h);
  }

  const texturaReverso = crearTextura((ctx, w, h) => {
    ctx.fillStyle = '#7a1f2b';
    ctx.fillRect(0, 0, w, h);
    marco(ctx, 30, 30, w - 60, h - 60, '#e0b354', 14);
    marco(ctx, 58, 58, w - 116, h - 116, '#e0b354', 4);
    ctx.fillStyle = '#e0b354';
    ctx.font = '220px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦', w / 2, h / 2);
  });

  function partirEnLineas(ctx, texto, anchoMaximo) {
    const lineas = [''];
    for (const palabra of texto.split(' ')) {
      const actual = lineas[lineas.length - 1];
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (actual && ctx.measureText(prueba).width > anchoMaximo) lineas.push(palabra);
      else lineas[lineas.length - 1] = prueba;
    }
    return lineas;
  }

  const crearFrente = (cita) => crearTextura((ctx, w, h) => {
    ctx.fillStyle = '#fbf5e6';
    ctx.fillRect(0, 0, w, h);
    marco(ctx, 30, 30, w - 60, h - 60, '#b8862f', 10);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#b8862f';
    ctx.font = '90px Georgia, serif';
    ctx.fillText('✦', w / 2, 140);
    ctx.fillText('✦', w / 2, h - 140);

    let tamano = 76;
    let lineas;
    do {
      ctx.font = `${tamano}px Georgia, serif`;
      lineas = partirEnLineas(ctx, cita, w - 140);
      tamano -= 4;
    } while (lineas.length * tamano * 1.35 > h - 420 || lineas.some((l) => ctx.measureText(l).width > w - 140));

    const interlinea = tamano * 1.4;
    const inicio = h / 2 - ((lineas.length - 1) * interlinea) / 2;
    ctx.fillStyle = '#2b2118';
    lineas.forEach((linea, i) => ctx.fillText(linea, w / 2, inicio + i * interlinea));
  });

  const geometria = new THREE.BoxGeometry(ANCHO, ALTO, GROSOR);
  const canto = new THREE.MeshLambertMaterial({ color: 0xe9dfc6 });
  const reverso = new THREE.MeshLambertMaterial({ map: texturaReverso });
  // Orden de caras de BoxGeometry: +x, -x, +y, -y, +z (reverso), -z (frente).
  const materialesMazo = [canto, canto, canto, canto, reverso, reverso];

  const mazo = new THREE.Group();
  mazo.rotation.set(-0.75, 0, 0.3);
  mazo.position.y = -0.4;
  escena.add(mazo);

  const cartas = [];
  for (let i = 0; i < TOTAL_CARTAS; i++) {
    const carta = new THREE.Mesh(geometria, materialesMazo);
    carta.position.set(
      (Math.random() - 0.5) * 0.04,
      (Math.random() - 0.5) * 0.04,
      (i - TOTAL_CARTAS / 2) * GROSOR * 1.15
    );
    carta.rotation.z = (Math.random() - 0.5) * 0.03;
    mazo.add(carta);
    cartas.push(carta);
  }

  const animaciones = new Set();

  function animar(objeto, destino, segundos) {
    const origen = {
      posicion: objeto.position.clone(),
      giro: objeto.quaternion.clone(),
      escala: objeto.scale.x,
    };
    return new Promise((terminar) => {
      animaciones.add({ objeto, origen, destino, inicio: performance.now(), ms: segundos * DURACION * 1000, terminar });
    });
  }

  function avanzarAnimaciones(ahora) {
    for (const a of animaciones) {
      const t = Math.min(Math.max((ahora - a.inicio) / a.ms, 0), 1);
      const suave = t * t * (3 - 2 * t);
      a.objeto.position.lerpVectors(a.origen.posicion, a.destino.posicion, suave);
      a.objeto.quaternion.slerpQuaternions(a.origen.giro, a.destino.giro, suave);
      a.objeto.scale.setScalar(THREE.MathUtils.lerp(a.origen.escala, a.destino.escala, suave));
      if (t === 1) {
        animaciones.delete(a);
        a.terminar();
      }
    }
  }

  const frenteHaciaCamara = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

  function destinoMostrada() {
    const altoVisible = 2 * (camara.position.z - Z_MOSTRADA) * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
    // Fracción de la pantalla que ocupa el encabezado, para que no tape la carta.
    const encabezado = document.querySelector('header').offsetHeight / canvas.clientHeight;
    const altoCarta = Math.min(0.68, 0.96 - encabezado);
    const escala = Math.min((altoVisible * altoCarta) / ALTO, (altoVisible * camara.aspect * 0.9) / ANCHO);
    const y = -altoVisible * Math.max(0.07, encabezado / 2);
    return { posicion: new THREE.Vector3(0, y, Z_MOSTRADA), giro: frenteHaciaCamara, escala };
  }

  const PROBABILIDAD_ESPECIAL = 0.01;
  let imagenEspecial = null;
  // Con file:// el navegador no deja usar la imagen en WebGL.
  if (location.protocol !== 'file:' && new URLSearchParams(location.search).has('jj')) {
    try {
      const imagen = new Image();
      imagen.src = 'sp.jpg';
      await imagen.decode();
      imagenEspecial = imagen;
      document.querySelector('h1').append(' ★');
    } catch (error) {
      console.error('No se pudo cargar la carta especial', error);
    }
  }

  const crearFrenteEspecial = () => crearTextura((ctx, w, h) => {
    const escala = Math.min(w / imagenEspecial.width, h / imagenEspecial.height);
    const ancho = imagenEspecial.width * escala;
    const alto = imagenEspecial.height * escala;
    // Mismo azul del borde de la imagen, para rellenar lo que no cubre.
    ctx.fillStyle = '#474571';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(imagenEspecial, (w - ancho) / 2, (h - alto) / 2, ancho, alto);
  });

  let estado = 'mazo';
  let mostrada = null;
  let ultimaCita = -1;
  let sobreElMazo = false;

  async function sacarCarta() {
    estado = 'moviendo';
    canvas.style.cursor = 'default';
    ayuda.textContent = ' ';

    const esEspecial = imagenEspecial !== null && Math.random() < PROBABILIDAD_ESPECIAL;
    let indice = ultimaCita;
    if (!esEspecial) {
      do indice = Math.floor(Math.random() * CITAS.length);
      while (indice === ultimaCita);
      ultimaCita = indice;
    }

    // Se evita la carta superior e inferior para que salga de dentro del mazo.
    const carta = cartas[1 + Math.floor(Math.random() * (cartas.length - 2))];
    const frente = new THREE.MeshLambertMaterial({
      map: esEspecial ? crearFrenteEspecial() : crearFrente(CITAS[indice]),
      emissive: 0x222222,
    });
    mostrada = {
      carta,
      frente,
      reposo: { posicion: carta.position.clone(), giro: carta.quaternion.clone(), escala: 1 },
    };
    carta.material = [canto, canto, canto, canto, reverso, frente];

    const fuera = carta.position.clone();
    fuera.x += ANCHO * 1.05;
    await animar(carta, { posicion: fuera, giro: carta.quaternion.clone(), escala: 1 }, 0.5);
    escena.attach(carta);
    await animar(carta, destinoMostrada(), 0.9);

    estado = 'mostrada';
    textoCita.textContent = esEspecial ? 'Carta especial: Star Platinum' : CITAS[indice];
    ayuda.textContent = 'Haz clic para devolver la carta al mazo';
    canvas.style.cursor = 'pointer';
  }

  async function devolverCarta() {
    estado = 'moviendo';
    canvas.style.cursor = 'default';
    ayuda.textContent = ' ';
    textoCita.textContent = '';

    const { carta, frente, reposo } = mostrada;
    mazo.attach(carta);
    const fuera = reposo.posicion.clone();
    fuera.x += ANCHO * 1.05;
    await animar(carta, { ...reposo, posicion: fuera }, 0.8);
    await animar(carta, reposo, 0.4);

    carta.material = materialesMazo;
    frente.map.dispose();
    frente.dispose();
    mostrada = null;
    estado = 'mazo';
    ayuda.textContent = 'Haz clic en el mazo para sacar una carta';
  }

  const rayo = new THREE.Raycaster();
  const puntero = new THREE.Vector2();

  function tocaElMazo(evento) {
    const area = canvas.getBoundingClientRect();
    puntero.set(
      ((evento.clientX - area.left) / area.width) * 2 - 1,
      -((evento.clientY - area.top) / area.height) * 2 + 1
    );
    rayo.setFromCamera(puntero, camara);
    return rayo.intersectObjects(mazo.children).length > 0;
  }

  canvas.addEventListener('pointermove', (evento) => {
    sobreElMazo = tocaElMazo(evento);
    if (estado === 'mazo') canvas.style.cursor = sobreElMazo ? 'pointer' : 'default';
  });

  canvas.addEventListener('click', (evento) => {
    if (estado === 'mostrada') devolverCarta();
    else if (estado === 'mazo' && tocaElMazo(evento)) sacarCarta();
  });

  canvas.addEventListener('keydown', (evento) => {
    if (evento.repeat || (evento.key !== 'Enter' && evento.key !== ' ')) return;
    evento.preventDefault();
    if (estado === 'mostrada') devolverCarta();
    else if (estado === 'mazo') sacarCarta();
  });

  function ajustarTamano() {
    const { clientWidth, clientHeight } = canvas;
    renderer.setSize(clientWidth, clientHeight, false);
    camara.aspect = clientWidth / clientHeight;
    camara.updateProjectionMatrix();
    mazo.scale.setScalar(Math.min(1, camara.aspect * 1.4));
    if (estado === 'mostrada') {
      const destino = destinoMostrada();
      mostrada.carta.position.copy(destino.posicion);
      mostrada.carta.scale.setScalar(destino.escala);
    }
  }

  addEventListener('resize', ajustarTamano);
  ajustarTamano();
  ayuda.textContent = 'Haz clic en el mazo para sacar una carta';

  renderer.setAnimationLoop((ahora) => {
    avanzarAnimaciones(performance.now());
    const elevacion = estado === 'mazo' && sobreElMazo ? -0.25 : -0.4;
    mazo.position.y += (elevacion - mazo.position.y) * 0.12;
    mazo.rotation.z = 0.3 + Math.sin(ahora / 1500) * 0.03;
    renderer.render(escena, camara);
  });
})();
