// Triângulos reais depois de skinning. Ferramenta de bancada, fora do laço do jogo.
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const p = new Vector3(), matriz = new Matrix4(), identidade = new Matrix4();
function amostra(mesh, filtrar) {
  const g = new BufferGeometry(), src = mesh.geometry, a = src.attributes.position;
  const pontos = new BufferAttribute(new Float32Array(a.count * 3), 3), indice = [], usados = new Set();
  const id = (i) => src.index ? src.index.getX(i) : i;
  for (let i = 0; i < (src.index?.count ?? a.count); i += 3) {
    if (filtrar && !filtrar(a, id(i))) continue;
    for (let k = 0; k < 3; k++) { indice.push(id(i+k)); usados.add(id(i+k)); }
  }
  if (!indice.length) throw new Error('Amostra vazia em ' + mesh.name);
  g.setAttribute('position', pontos);
  g.setIndex(indice);
  let bvh;
  return (inversa) => {
    matriz.copy(inversa).multiply(mesh.matrixWorld);
    for (const i of usados) {
      mesh.getVertexPosition(i, p).applyMatrix4(matriz);
      pontos.setXYZ(i, p.x, p.y, p.z);
    }
    if (bvh) bvh.refit();
    else bvh = new MeshBVH(g, { indirect: true });
    return bvh;
  };
}

export function testeLuvas(hero, w) {
  let luvas;
  hero.root.traverse((o) => {
    if (o.isSkinnedMesh && [o.material].flat().some((m) => m.name === 'Couro de ameixa')) luvas = o;
  });
  if (!luvas) throw new Error('Luva de Iara ausente');
  const partes = [];
  w.sword.traverse((o) => { if (o.isMesh) partes.push(amostra(o)); });
  const maos = ['direita', 'esquerda'].map((lado, i) => [
    lado, amostra(luvas, (a, j) => a.getX(j) * (i ? 1 : -1) > 0.536),
  ]);
  const inversa = new Matrix4();
  const dedos = {};
  for (const [nome, lado] of [['direita', 'R'], ['esquerda', 'L']]) {
    dedos[nome] = [];
    const a = luvas.geometry.attributes;
    for (const dedo of ['Index', 'Middle', 'Ring', 'Little', 'Thumb']) {
      const ids = new Set();
      luvas.skeleton.bones.forEach((b, i) => { if (b.name.startsWith('J_Bip_'+lado+'_'+dedo)) ids.add(i); });
      const parte = amostra(luvas, (_, i) => {
        for (let k=0; k<4; ++k) {
          if (ids.has(a.skinIndex.getComponent(i, k)) && a.skinWeight.getComponent(i, k) > 0.49) return true;
        }
        return false;
      });
      dedos[nome].push([dedo, parte]);
    }
  }
  let malhas, anterior;
  return (medirDedos = false) => {
    hero.root.updateMatrixWorld(true);
    inversa.copy(w.sword.matrixWorld).invert();
    if (!malhas || anterior !== w.tip) {
      malhas = partes.map((f) => f(inversa));
      anterior = w.tip;
    }
    const resultado = {};
    for (const [lado, calcular] of maos) {
      const mao = calcular(inversa);
      let pares = 0, menor = Infinity, maior = -Infinity;
      for (const m of malhas) mao.bvhcast(m, identidade, { intersectsTriangles(a, b) {
        if (a.intersectsTriangle(b)) {
          ++pares;
          a.getMidpoint(p);
          menor = Math.min(menor, p.x); maior = Math.max(maior, p.x);
        }
        return false;
      } });
      resultado[lado] = { pares, faixaMm: pares ? [menor, maior].map((x) => Math.round(1000*x)) : [] };
      if (medirDedos) {
        const folgas = {};
        for (const [nome, aplicar] of dedos[lado]) {
          const dedo = aplicar(inversa);
          dedo.geometry.boundsTree = dedo;
          let d = Infinity;
          for (const m of malhas) {
            const perto = m.closestPointToGeometry(dedo.geometry, identidade, {}, null, 0, d);
            if (perto) d = Math.min(d, perto.distance);
          }
          folgas[nome] = Math.round(d * 100000) / 100;
        }
        resultado[lado].folgaMm = folgas;
      }
    }
    return resultado;
  };
}

// Corpo sob a saia, coxas, botas e solas. Exclui o cinto e os acessórios do quadril.
export function testeBainha(hero, w) {
  const alvos = [], partes = [];
  hero.root.traverse((o) => {
    if (!o.isSkinnedMesh || !/Body_00_SKIN|Shoes_01_CLOTH|^(Couro|Camurça|Sola)$/.test([o.material].flat()[0].name)) return;
    alvos.push(amostra(o, (a, i) => a.getY(i) < 0.94));
  });
  w.saya.traverse((o) => { if (o.isMesh) partes.push(amostra(o)); });
  if (alvos.length < 5 || !partes.length) throw new Error('Geometria incompleta na prova da bainha');
  const inversa = new Matrix4();
  let fixa;
  return () => {
    hero.root.updateMatrixWorld(true);
    inversa.copy(w.saya.matrixWorld).invert();
    fixa ||= partes.map((f) => f(inversa));
    let menor = Infinity;
    for (const f of alvos) {
      const alvo = f(inversa);
      alvo.geometry.boundsTree = alvo;
      for (const a of fixa) {
        const perto = a.closestPointToGeometry(alvo.geometry, identidade, {}, null, 0, menor);
        if (perto) menor = Math.min(menor, perto.distance);
      }
    }
    return menor * 100;
  };
}

// Paredes de dentro e de fora da bainha contra a espada inteira, incluindo
// o colar, as incrustações e a geometria interpolada do alvo de saque.
export function testeEstojo(hero, w) {
  const partes = [], dentro = [], inv = new Matrix4();
  w.saya.traverse((o) => { if (o.isMesh) dentro.push(amostra(o)); });
  w.sword.traverse((o) => { if (o.isMesh) partes.push(amostra(o)); });
  if (!partes.length || !dentro.length) throw new Error('Lâmina ou bainha ausente');
  let fixa;
  return () => {
    hero.root.updateMatrixWorld(true);
    inv.copy(w.saya.matrixWorld).invert();
    fixa ||= dentro.map((f) => f(inv));
    let pares = 0, minimo = Infinity, maximo = -Infinity;
    for (const parte of partes) {
      const lamina = parte(inv);
      for (const m of fixa) lamina.bvhcast(m, identidade, { intersectsTriangles(a, b) {
        if (a.intersectsTriangle(b)) {
          ++pares;
          a.getMidpoint(p);
          minimo = Math.min(minimo, p.x); maximo = Math.max(maximo, p.x);
        }
        return false;
      } });
    }
    return { pares, faixaMm: pares ? [minimo, maximo].map(v => Math.round(v*1000)) : [] };
  };
}
