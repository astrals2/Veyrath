# Agulhas · conferência de arte

Blender 5.3.1. Executar veios.py, costao.py, andorinha.py e barqueiro.py em ordem. Reimportação e poses em prova_costa.py com `-- barco rocha porto` e `-- atracadouro`.

| Verificação | Resultado |
|---|---|
| 6 rochas | 1.024 ou 1.344 triângulos por visual, 92 por colisão fechada. 830 instâncias. Escalada, subida da borda e abertura de planador testadas nas seis variantes. |
| Andorinha | 18.230 triângulos. Embarque, deslocamento de 6,84 m em 1,5 s e desembarque nos seis pontos de partida. |
| Damião | 16.126 triângulos. Idle, contato com o cais, diálogo e concessão de licença verificados. |
| Marcenaria | 21 cofres, 2.040 triângulos por cofre. Removidas 36 faces redundantes na junção do cais. |
| Pisos | 30 entradas em audit-floors.js antes e depois. Zero em fight, poke, grassInside e overlap. Mesmos cinco pontos noCol preexistentes nos marcos de viagem. Preservados os 15 locais e as 135 âncoras anteriores. |
| Integração | Módulos do jogo em Node e Three.js com GLBs locais. Chrome sem resposta na captura. Materiais e poses inspecionados no Blender. |
| Pacote | 97.825.133 bytes em assets. Build aprovado, 16 testes passaram e validate:design sem avisos. |
