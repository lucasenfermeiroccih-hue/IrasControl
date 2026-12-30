#!/usr/bin/env python3
"""
Lê as fichas oficiais do SINAN (PDF do portalsinan.saude.gov.br) e gera, para
cada uma, os campos digitáveis com a posição de escrita no PDF.

Uso: python3 scripts/nvh/gerar-catalogo-sinan.py PASTA_DOS_PDFS
Entrada: scripts/nvh/fichas-sinan.json (lista de agravos e arquivos).
Saída: public/sinan/<id>.pdf, public/sinan/campos/<id>.json e
       src/modules/nvh/data/fichas.json (índice da lista suspensa).

Como lê: cada campo da ficha tem um quadradinho com o número. A célula vai do
número até o próximo número à direita e abaixo. Dentro dela, quadrados vazios
são caixas de código, riscos verticais são "pentes" (um dígito por casa) e
"1 - Sim 2 - Não" vira lista de opções. Coordenadas: origem no alto à esquerda.
Requer pdfplumber.
"""
import json, re, shutil, statistics, sys, unicodedata
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import pdfplumber

RAIZ = Path(__file__).resolve().parents[2]
SIM_NAO = [["1", "Sim"], ["2", "Não"], ["9", "Ignorado"]]

def norm(s):
    s = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", s)).strip()

# (campo comum, padrão no rótulo normalizado, n máximo) — preenchidos pelo cadastro
COMUNS = [
    ("tipo_notificacao", r"^tipo de notific"), ("agravo", r"^agravo"), ("data_notificacao", r"^data d[ao]? ?notifica"),
    ("municipio_notificacao", r"^municipio de? ?notific"), ("unidade_nome", r"^unidade de? ?saude|^unidade notificadora"),
    ("data_sintomas", r"^data d[oae]s? ?(primeiros? ?sin(t|)omas|atendimento$|1 ?os? ?sintomas|diagnostico|acidente|ocorrencia|inicio)"),
    ("paciente_nome", r"^nome d[oa] ?paciente"), ("nascimento", r"^data d[eo] ?nascimento"), ("idade", r"^(ou )?idade"),
    ("sexo", r"^sexo"), ("gestante", r"^gestante"), ("raca", r"^raca"), ("escolaridade", r"^escolaridade"),
    ("cns", r"^numero do cartao"), ("mae_nome", r"^nome da? ?mae"), ("municipio", r"^municipio de? ?residencia"),
    ("distrito", r"^distrito"), ("bairro", r"^bairro"), ("logradouro", r"^logradouro"), ("numero", r"^numero$"),
    ("complemento", r"^complemento"), ("geo1", r"^geo ?campo ?1"), ("geo2", r"^geo ?campo ?2"),
    ("referencia", r"^ponto de? ?referencia"), ("cep", r"^cep"), ("telefone", r"^(ddd )?telefone"), ("zona", r"^zona"),
    ("pais", r"^pais"), ("data_investigacao", r"^data da? ?investiga"), ("ocupacao", r"^ocupacao"),
]
OPCOES = {
    "sexo": [["M", "Masculino"], ["F", "Feminino"], ["I", "Ignorado"]],
    "gestante": [["1", "1º trimestre"], ["2", "2º trimestre"], ["3", "3º trimestre"], ["4", "Idade gestacional ignorada"],
                 ["5", "Não"], ["6", "Não se aplica"], ["9", "Ignorado"]],
    "raca": [["1", "Branca"], ["2", "Preta"], ["3", "Amarela"], ["4", "Parda"], ["5", "Indígena"], ["9", "Ignorado"]],
    "escolaridade": [["0", "Analfabeto"], ["1", "1ª a 4ª série incompleta do EF"], ["2", "4ª série completa do EF"],
                     ["3", "5ª a 8ª série incompleta do EF"], ["4", "Ensino fundamental completo"], ["5", "Ensino médio incompleto"],
                     ["6", "Ensino médio completo"], ["7", "Educação superior incompleta"], ["8", "Educação superior completa"],
                     ["9", "Ignorado"], ["10", "Não se aplica"]],
    "zona": [["1", "Urbana"], ["2", "Rural"], ["3", "Periurbana"], ["9", "Ignorado"]],
}

_TEMPO = [["1", "0 a 1h"], ["2", "1 a 3h"], ["3", "3 a 6h"], ["4", "6 a 12h"], ["5", "12 a 24h"], ["6", "24h e mais"], ["9", "Ignorado"]]
_REAG = [["1", "Reagente"], ["2", "Não reagente"], ["3", "Inconclusivo"], ["4", "Não realizado"]]
_POS = [["1", "Positivo"], ["2", "Negativo"], ["3", "Inconclusivo"], ["4", "Não realizado"]]
def _data_influenza(x, y): return {"tipo": "data", "casas": [round(x + d, 1) for d in (0, 12, 29, 41, 54.9, 69.8, 84.7, 99.6)], "yc": y, "extras": None}

# O que o desenho da ficha não deixa ler sozinho (conferido no PDF)
AJUSTES = {
    ("botulismo-v5", 47): {"rotulo": "Produção do alimento suspeito"},
    ("botulismo-v5", 48): {"rotulo": "Se industrial/comercial: marca, data de validade e lote", "tipo": "texto"},
    ("botulismo-v5", 74): {"rotulo": "Tipo de toxina isolada na amostra"},
    ("coqueluche-v5", 40): {"rotulo": "Sinais e sintomas"},
    ("rota-net-v5", 61): {"rotulo": "Diarréia por rotavírus"},
    ("tetano-acidental-v5", 38): {"rotulo": "Manifestações clínicas"},
    ("animais-peconhentos-v5", 38): {"opcoes": _TEMPO},
    ("animais-peconhentos-v5", 57): {"opcoes": [["1", "Cura"], ["2", "Óbito por acidentes por animais peçonhentos"], ["3", "Óbito por outras causas"], ["9", "Ignorado"]]},
    ("esquistossomose-v5", 34): {"opcoes": [["0", "0 (zero)"], ["1", "1 (um) ou mais ovos"], ["9", "Não realizado"]]},
    ("ficha-dengchik-final", 37): {"rotulo": "Exame PRNT: data da coleta", "tipo": "data", "casas": [316.4, 328.4, 344.5, 356.5, 370.6, 385.4, 400.3, 415.2], "yc": 700.3, "w": 110, "itens": None, "opcoes": None, "extras": None},
    ("ficha-dengchik-final", 38): {"rotulo": "Resultado da sorologia de chikungunya e do PRNT", "tipo": "grupo", "opcoes": _REAG, "itens": [{"id": "c38_1", "rotulo": "", "caixa": [467.3, 672.0]}, {"id": "c38_2", "rotulo": "", "caixa": [500.2, 671.8]}, {"id": "c38_3", "rotulo": "", "caixa": [540.8, 672.7]}]},
    **{("ficha-dengchik-final", n): {"rotulo": f"Resultado: {r}", "opcoes": _POS} for n, r in ((40, "sorologia IgM dengue"), (42, "NS1"), (44, "isolamento viral"), (46, "RT-PCR"))},
    ("aids-crianca-v5", 37): {"tipo": "opcao", "caixa": [318.4, 581.4], "itens": None, "opcoes": [["1", "Relações sexuais com homens"], ["2", "Relações sexuais com mulheres"], ["3", "Relações sexuais com homens e mulheres"], ["4", "Não foi transmissão sexual"], ["9", "Ignorado"]]},
    ("aids-crianca-v5", 38): {"rotulo": "Transmissão sanguínea", "tipo": "grupo", "opcoes": SIM_NAO, "itens": [{"id": f"c38_{i}", "rotulo": "", "caixa": q} for i, q in enumerate([[447.5, 574.6], [559.0, 574.6], [447.0, 606.6], [559.3, 602.4]], 1)]},
    ("chagas-v5", 47): {"tipo": "data", "casas": [64.2, 79.4, 93.9, 108.1, 122.5, 136.3, 150.7, 165.1], "yc": 253.5, "itens": None, "opcoes": None, "extras": None},
    ("chagas-v5", 48): {"tipo": "grupo", "opcoes": _REAG, "itens": [{"id": f"c48_{i}", "rotulo": "", "caixa": q} for i, q in enumerate([[292.1, 219.5], [325.8, 218.1], [292.1, 232.5], [325.8, 231.1]], 1)]},
    ("chagas-v5", 49): {"tipo": "grupo", "opcoes": _REAG, "itens": [{"id": f"c49_{i}", "rotulo": "", "caixa": q} for i, q in enumerate([[484.8, 221.7], [518.6, 220.3], [484.8, 234.8], [518.6, 233.3]], 1)]},
    ("chagas-v5", 50): {"opcoes": _REAG}, ("febre-maculosa-v5", 43): {"opcoes": _REAG}, ("src-v5", 39): {"opcoes": _REAG},
    ("peste-v5", 39): {"tipo": "data", "casas": [236.4, 251.6, 266.0, 280.2, 294.6, 308.4, 322.8, 337.2], "yc": 621.3, "itens": None, "opcoes": None, "extras": None},
    ("peste-v5", 40): {"tipo": "grupo", "opcoes": _REAG, "caixa": None, "itens": [{"id": "c40_1", "rotulo": "", "caixa": [512.9, 588.0]}, {"id": "c40_2", "rotulo": "", "caixa": [512.9, 601.0]}]},
    ("exantematica-v5", 48): {"opcoes": _REAG},
    ("febre-tifoide-v5", 46): {"opcoes": [["1", "Salmonella typhi"], ["2", "Salmonella spp"], ["3", "Negativo"], ["4", "Outro agente"]]},
    ("botulismo-v5", 60): {"opcoes": None},
    ("influenza-v5", 44): {"tipo": "opcao", "caixa": [45.9, 72.3], "opcoes": [["1", "Não coletou"], ["2", "Secreção de oro e nasofaringe"], ["3", "Tecido post-mortem"], ["4", "Lavado bronco-alveolar"], ["5", "Outro"], ["9", "Ignorado"]], "extras": [{"id": "c44_e1", "rotulo": "Outro, especifique", "x": 236, "y": 84.5, "w": 170}]},
    ("influenza-v5", 45): _data_influenza(454.1, 98.9), ("influenza-v5", 51): _data_influenza(326.0, 464.9), ("influenza-v5", 52): _data_influenza(454.1, 463.9),
    ("influenza-v5", 48): {"tipo": "opcao", "caixa": [389.3, 380.1], "opcoes": [["1", "SRAG por influenza"], ["2", "SRAG por outros vírus respiratórios"], ["3", "SRAG por outros agentes etiológicos"], ["4", "SRAG não especificada"]], "extras": [{"id": "c48_e1", "rotulo": "Outros agentes, especifique", "x": 212, "y": 382.5, "w": 150}]},
    ("influenza-v5", 49): {"tipo": "opcao", "caixa": [539.7, 380.1], "opcoes": [["1", "Laboratorial"], ["2", "Clínico-epidemiológico"], ["3", "Clínico"]]},
    ("influenza-v5", 50): {"tipo": "opcao", "caixa": [253.1, 442.2], "opcoes": [["1", "Recebeu alta por cura"], ["2", "Evoluiu para óbito"], ["9", "Ignorado"]]},
    ("tuberculose-v5", 31): {"casas": [61.7, 76.6, 91.4, 106.3, 121.2, 136.1, 150.9, 165.8, 182.1, 194.1], "extras": None},
    ("tuberculose-v5", 32): {"tipo": "opcao", "caixa": [549.5, 472.7], "opcoes": [["1", "Caso novo"], ["2", "Recidiva"], ["3", "Reingresso após abandono"], ["4", "Não sabe"], ["5", "Transferência"], ["6", "Pós-óbito"]]},
    ("intoxicacao-exogena-v5", 45): {"casas": [459.1, 473.5, 488.0, 502.4, 516.9, 532.9, 547.4, 561.8], "extras": None},
    ("violencia-v5", 51): {"casas": [493.4, 505.4, 525.4, 537.4]}, ("violencia-v5", 53): {"extras": None},
    ("febre-do-nilo", 51): {"tipo": "texto", "caixa": None, "opcoes": None}, ("febre-maculosa-v5", 46): {"tipo": "texto", "caixa": None, "opcoes": None},
    ("rota-net-v5", 64): {"tipo": "data", "caixa": None, "opcoes": None, "casas": [185.1, 198.6, 211.7, 226.4, 240.8, 254.3, 268.7, 282.9], "yc": 149.8, "extras": None},
    ("pfa-v5", 55): {"rotulo": "Hipótese diagnóstica (código da tabela anexa)", "tipo": "texto", "casas": [205.4, 219.4, 233.2, 246.8], "yc": 174.0, "itens": None},
    ("pfa-v5", 61): {"rotulo": "Data do envio do nível local para o estadual"}, ("pfa-v5", 62): {"rotulo": "Data do envio do nível estadual para o LRR"},
    ("pfa-v5", 84): {"rotulo": "Diagnóstico do caso descartado (código da tabela anexa)", "tipo": "texto", "casas": [109.9, 123.8, 137.8, 151.7], "yc": 708.0, "itens": None},
    **{("tetano-neonatal-v5", n): {"rotulo": r} for n, r in ((35, "Data da 1ª dose"), (36, "Data da 2ª dose"), (37, "Data da 3ª dose"), (38, "Data do último reforço"))},
    **{("surto-dta-v5", n): {"rotulo": "Nº de amostras" if n in (41, 49) else "Nº de positivas", "x": x, "y": y, "w": 28, "extras": None} for n, x, y in ((41, 272.9, 124.9), (43, 272.9, 153.0), (45, 272.3, 181.8), (47, 272.3, 211.2), (49, 540.0, 124.9), (51, 539.4, 153.3), (53, 539.7, 181.7), (55, 539.7, 211.1))},
    ("sifilis-congenita", 35): {"opcoes": SIM_NAO},
    ("ficha-hepatites-virais", 47): {"tipo": "opcao", "caixa": [224.4, 446.9], "w": 180, "itens": None, "opcoes": [[str(i), f"Genótipo {i}"] for i in range(1, 7)] + [["7", "Não se aplica"], ["9", "Ignorado"]]},
    ("ficha-dengchik-final", 41): {"rotulo": "Exame NS1: data da coleta"},
    ("ficha-dengchik-final", 43): {"rotulo": "Isolamento viral: data da coleta", "casas": [61.0, 75.5, 90.7, 102.7, 116.6, 131.5, 146.4, 161.3], "yc": 779.8, "extras": None},
    ("ficha-dengchik-final", 45): {"rotulo": "RT-PCR: data da coleta", "casas": [333.8, 345.8, 362.9, 374.9, 390.2, 405.1, 420.0, 434.5]},
    ("influenza-v5", 1): {"comum": "data_notificacao"},
    ("influenza-v5", 3): {"comum": "municipio_notificacao"},
    ("influenza-v5", 6): {"comum": "paciente_nome"},
    ("influenza-v5", 14): {"y": 293.0},
    ("influenza-v5", 28): {"tipo": "data", "casas": [457.2, 469.2, 486.2, 498.2, 512.2, 527.0, 541.9, 556.8], "extras": None},
    ("influenza-v5", 40): {"tipo": "opcao", "caixa": [416.5, 768.5], "opcoes": [["1", "Não usou"], ["2", "Sim, invasivo"], ["3", "Sim, não invasivo"], ["9", "Ignorado"]]},
    ("influenza-v5", 41): {"tipo": "opcao", "caixa": [287.0, 798.5], "opcoes": SIM_NAO},
    ("meningite-v5", 56): {"tipo": "data"},
    ("pfa-v5", 20): {"tipo": "texto", "itens": None, "opcoes": None},
    ("pfa-v5", 21): {"rotulo": "Logradouro (rua, avenida,...)", "comum": "logradouro", "tipo": "texto", "caixa": None, "par": None, "opcoes": None},
    ("pfa-v5", 3): {"casas": [450.2, 463.7, 477.0, 490.0, 502.3, 515.8, 530.2, 544.0]},
    ("notificacao-individual-v5", 31): {"casas": [57.4, 71.8, 86.2, 100.7, 115.2, 129.7, 144.1, 158.6, 173.0, 187.5]},
    ("lta-v5", 41): {"casas": [68.4, 83.3, 97.4, 111.6, 126.0, 139.8, 154.2, 168.5]},
    ("sifilis-congenita", 7): {"casas": [463.9, 477.6, 491.8, 506.2, 520.1, 534.6, 549.1, 563.0]},
    ("rota-net-v5", 6): {"casas": None, "yc": None, "w": 300, "extras": [{"id": "c6_e1", "rotulo": "Código", "casas": [369.8, 384.2, 398.6, 413.0, 427.4, 441.8], "y": 218.0}]},
    # riscado ou já impresso na ficha: não se preenche
    **{(f, n): {"fixo": True} for f in ("rota-net-v5", "src-v5", "tetano-neonatal-v5", "sifilis-congenita") for n in (12, 14)},
    ("sifilis-gestante", 11): {"fixo": True},
    ("violencia-v5", 6): {"comum": None},
    ("violencia-v5", 7): {"comum": "unidade_nome"},
    ("violencia-v5", 8): {"comum": "unidade_nome", "casas": None, "yc": None, "x": 62, "y": 230.5, "w": 270, "extras": [{"id": "c8_e1", "rotulo": "Código (CNES)", "casas": [338.0, 353.7, 369.0, 384.0, 399.0, 413.6, 429.0], "y": 233.0}]},
    ("violencia-v5", 9): {"casas": [448.0, 462.7, 477.0, 491.5, 506.0, 520.5, 535.4, 550.2], "yc": 224.0},
}

# Caixas falsas (pedaços do desenho) que não são para preencher: centro da caixa
REMOVER = {
    ("drt-acidente-trabalho-biologico", 46): [(67.0, 66.9)], ("drt-cancer", 49): [(67.0, 108.2)], ("drt-cancer", 50): [(192.0, 241.5)],
    ("drt-pneumoconioses", 51): [(65.5, 183.1), (293.9, 185.6), (421.2, 184.2)], ("drt-pneumoconioses", 52): [(191.3, 215.2)],
    ("drt-pneumoconioses", 53): [(293.9, 185.6), (421.2, 184.2)], ("drt-transtornosmentais", 49): [(67.0, 108.2)],
    ("drt-transtornosmentais", 50): [(372.7, 100.5)], ("aids-adulto-v5", 40): [(183.0, 766.3)],
}
_OPC = [(9999, "")]
# Tabelas e caixas com o rótulo à esquerda: (ficha, campo) -> (linhas, colunas),
# cada uma com o limite (y ou x, em pontos) e o nome. Conferido no PDF.
GRADES = {
    ("aids-adulto-v5", 34): ([(600, 0), (9999, 1)], [(400, ["Uso de drogas injetáveis", "Tratamento/hemotransfusão para hemofilia"]), (9999, ["Transfusão sanguínea", "Acidente com material biológico com posterior soroconversão até 6 meses"])]),
    ("aids-adulto-v5", 40): ([(782, 0), (9999, 1)], [(150, ["Teste de triagem", ""]), (200, ["Data da coleta: teste de triagem", "Teste rápido 1"]), (300, ["", "Teste rápido 2"]), (330, ["Teste confirmatório", "Teste rápido 3"]), (380, ["", "Data da coleta: teste rápido 3"]), (9999, ["Data da coleta: teste confirmatório", ""])]),
    ("aids-crianca-v5", 38): ([(590, 0), (9999, 1)], [(500, ["Uso de drogas injetáveis", "Tratamento/hemotransfusão para hemofilia"]), (9999, ["Transfusão sanguínea", "Acidente com material biológico com posterior soroconversão até 6 meses"])]),
    ("anti-rabico-v5", 47): (_OPC, [(100, "1ª dose: dia"), (125, "1ª dose: mês"), (185, "2ª dose: dia"), (215, "2ª dose: mês"), (275, "3ª dose: dia"), (300, "3ª dose: mês"), (360, "4ª dose: dia"), (390, "4ª dose: mês"), (445, "5ª dose: dia"), (9999, "5ª dose: mês")]),
    ("anti-rabico-v5", 56): None,
    ("botulismo-v5", 60): ([(328, "Soro"), (346, "Fezes"), (364, "Alimento 1"), (381, "Alimento 2"), (9999, "Outros")], [(180, "Qual"), (230, "Coletou material?"), (380, "Data da coleta"), (420, "Resultado"), (9999, "Tipo de toxina")]),
    ("chagas-v5", 48): ([(226, "S1"), (9999, "S2")], [(310, "IgM"), (9999, "IgG")]),
    ("chagas-v5", 49): ([(228, "S1"), (9999, "S2")], [(500, "IgM"), (9999, "IgG")]),
    ("chagas-v5", 50): ([(300, "S1"), (9999, "S2")], [(230, "IgM"), (330, "Título IgM 1:"), (440, "IgG"), (9999, "Título IgG 1:")]),
    ("peste-v5", 40): ([(595, "S1"), (9999, "S2")], [(9999, "ELISA")]),
    ("peste-v5", 41): (_OPC, [(230, "IgM"), (380, "Título IgM 1:"), (430, "IgG"), (9999, "Título IgG 1:")]),
    ("exantematica-v5", 48): ([(140, "outras exantemáticas"), (165, "S1"), (183, "S2"), (9999, "Re-teste")], [(228, "Sarampo IgM"), (280, "Sarampo IgG"), (335, "Rubéola IgM"), (400, "Rubéola IgG"), (455, "Outras IgM"), (480, "Outras IgG"), (9999, "Qual")]),
    ("febre-do-nilo", 40): ([(674, 0), (9999, 1)], [(80, ["Dengue", "Outra arbovirose"]), (200, ["Data: dengue", "Outra arbovirose: qual"]), (345, ["Data: febre amarela", "Data: outra arbovirose"]), (400, ["Febre amarela", ""]), (9999, ["Data: febre amarela", ""])]),
    ("febre-do-nilo", 60): (_OPC, [(290, "IgM"), (9999, "IgG")]),
    ("febre-do-nilo", 63): (_OPC, [(350, "IgM"), (9999, "IgG")]),
    ("febre-do-nilo", 66): (_OPC, [(350, "IgM"), (9999, "IgG")]),
    ("febre-do-nilo", 68): (_OPC, [(100, "Sangue"), (150, "Líquor"), (200, "Tecido"), (9999, "Qual tecido")]),
    ("febre-do-nilo", 71): (_OPC, [(100, "Sangue"), (150, "Líquor"), (200, "Tecido"), (9999, "Qual tecido")]),
    ("febre-do-nilo", 74): (_OPC, [(100, "Cérebro"), (150, "Vísceras"), (9999, "Quais vísceras")]),
    ("febre-do-nilo", 75): ([(505, "Histopatológico"), (9999, "Imunohistoquímica")], _OPC),
    ("febre-maculosa-v5", 43): ([(104, "S1"), (9999, "S2")], [(200, "Data da coleta"), (330, "IgM"), (440, "Título IgM 1:"), (480, "IgG"), (9999, "Título IgG 1:")]),
    ("febre-tifoide-v5", 46): ([(104, "1ª amostra"), (143, "2ª amostra"), (9999, "3ª amostra")], [(119, None), (209, "Hemocultura: outro agente"), (240, None), (330, "Coprocultura: outro agente"), (358, None), (455, "Urocultura: outro agente"), (480, None), (9999, "Outros: outro agente")]),
    ("ficha-dengchik-final", 38): (_OPC, [(480, "Sorologia S1"), (520, "Sorologia S2"), (9999, "PRNT")]),
    ("ficha-hepatites-virais", 40): ([(190, "linha 1"), (203, "linha 2"), (9999, "linha 3")], [(75, "UF"), (240, "Município de exposição"), (480, "Local de exposição"), (9999, "Fone")]),
    ("ficha-hepatites-virais", 41): ([(303, "comunicante 1"), (316, "comunicante 2"), (328, "comunicante 3"), (341, "comunicante 4"), (9999, "comunicante 5")], [(100, "Nome"), (155, "Idade (D, M ou A)"), (230, "Tipo de contato (1 a 5, 9)"), (290, "HBsAg (1 a 4, 9)"), (352, "Anti-HBc total (1 a 4, 9)"), (415, "Anti-HCV (1 a 4, 9)"), (484, "Indicada vacina hepatite B (1, 2, 3, 9)"), (9999, "Indicada imunoglobulina (1, 2, 9)")]),
    ("intoxicacao-exogena-v5", 52): ([(222, "1ª opção"), (237, "2ª opção"), (9999, "3ª opção")], _OPC),
    ("intoxicacao-exogena-v5", 54): ([(310, "1ª opção"), (325, "2ª opção"), (9999, "3ª opção")], _OPC),
    ("intoxicacao-exogena-v5", 50): ([(130, "agente 1"), (150, "agente 2"), (9999, "agente 3")], [(300, "Nome comercial/popular"), (9999, "Princípio ativo")]),
    ("drt-acidente-trabalho-grave", 63): ([(295, "1ª parte do corpo"), (308, "2ª parte do corpo"), (9999, "3ª parte do corpo")], _OPC),
    ("pfa-v5", 55): (_OPC, [(235, "1º número"), (9999, "2º número")]),
    ("pfa-v5", 84): (_OPC, [(140, "1º número"), (9999, "2º número")]),
    ("pfa-v5", 67): ([(286, "1º resultado"), (298, "2º resultado"), (9999, "3º resultado")], _OPC),
    ("pfa-v5", 43): None, ("pfa-v5", 71): None,
    ("src-v5", 39): (_OPC, [(253, "S1 IgM"), (300, "S1 IgG"), (337, "S2 IgM"), (390, "S2 IgG"), (432, "S3 IgM"), (9999, "S3 IgG")]),
    ("rota-net-v5", 31): ([(522, "vômitos"), (9999, "diarreia")], [(100, None), (240, "Nº de episódios em 24 h"), (320, "Duração (dias)"), (9999, None)]),
    ("surto-dta-v5", 33): ([(599, "Náuseas"), (612, "Vômitos"), (625, "Diarreia"), (637, "Cefaleia"), (650, "Dor abdominal"), (663, "Neurológicos"), (9999, "Outros")], [(356, None), (390, "Nº de doentes"), (430, "%"), (9999, None)]),
    ("meningite-v5", 33): ([(550, 0), (572, 1), (593, 2), (9999, 3)], [(180, ["Polissacarídica A/C", "Polissacarídica B/C", "Conjugada meningo C", "BCG"]), (215, ["Polissacarídica A/C: nº de doses", "Polissacarídica B/C: nº de doses", "Conjugada meningo C: nº de doses", "BCG: nº de doses"]), (340, ["Polissacarídica A/C: data da última dose", "Polissacarídica B/C: data da última dose", "Conjugada meningo C: data da última dose", "BCG: data da última dose"]), (370, ["Tríplice viral", "Hemófilo (Tetravalente ou Hib)", "Pneumococo", "Outra"]), (400, ["", "", "", "Outra: qual"]), (440, ["Tríplice viral: nº de doses", "Hemófilo: nº de doses", "Pneumococo: nº de doses", "Outra: nº de doses"]), (9999, ["Tríplice viral: data da última dose", "Hemófilo: data da última dose", "Pneumococo: data da última dose", "Outra: data da última dose"])]),
    ("surto-dta-v5", 32): ([(599, "menor de 1 ano"), (612, "1 a 4 anos"), (625, "5 a 9 anos"), (637, "10 a 19 anos"), (650, "20 a 49 anos"), (663, "50 anos e mais"), (675, "idade ignorada"), (9999, "total")], [(140, "Masculino"), (190, "Feminino"), (230, "Sexo ignorado"), (9999, "Total")]),
}
for _k in [k for k, v in GRADES.items() if v is None]: del GRADES[_k]

def gradear(fid, c):
    g = GRADES.get((fid, c["n"]))
    if not g: return
    achar = lambda faixas, v: next(r for lim, r in faixas if v < lim)
    for i in (c.get("itens") or []) + (c.get("extras") or []):
        x, y = i["caixa"] if "caixa" in i else ((i.get("casas") or [i.get("x")])[0], i["y"])
        l, k = achar(g[0], y), achar(g[1], x)
        if k is None: 
            if fid == "febre-tifoide-v5": 
                col = achar([(209, "hemocultura"), (330, "coprocultura"), (455, "urocultura"), (9999, "outros exames")], x)
                i["rotulo"] = f"{'Resultado' if 'caixa' in i else 'Data da coleta'}: {col}, {l}"
            continue
        r = k[l] if isinstance(k, list) else " · ".join(t for t in (k, l) if t)
        if r: i["rotulo"] = r

def acrescentar(fid, campos):
    """Caixas que o desenho põe na célula vizinha ou fora da célula do campo."""
    por = {c["n"]: c for c in campos if c["n"]}
    item = lambda c, r, x, y, o=None: c["itens"].append({"id": f"c{c['n']}_{len(c['itens']) + 1}", "rotulo": r, "caixa": [x, y], **({"opcoes": o} if o else {})})
    if fid == "ficha-hepatites-virais":
        for r, x, y in (("Água/alimento contaminado", 68.5, 107.5), ("Três ou mais parceiros sexuais", 68.5, 123.5), ("Transplante", 68.5, 135.0),
                        ("Tratamento dentário", 269.5, 107.5), ("Hemodiálise", 269.5, 123.0), ("Outras", 269.5, 135.0)): item(por[38], r, x, y)
        c = por[46]; c["opcoes"] = [["1", "Reagente/Positivo"], ["2", "Não reagente/Negativo"], ["3", "Inconclusivo"], ["4", "Não realizado"]]
        next(i for i in c["itens"] if i["rotulo"].startswith("Caixa"))["rotulo"] = "Anti-HEV - IgM"
        for r, x, y in (("HBsAg", 349.4, 442.0), ("HBeAg", 428.5, 442.8), ("Anti-HBc IgM", 349.3, 455.1), ("Anti-HBe", 428.4, 455.8), ("Anti-HCV", 499.2, 455.6),
                        ("Anti-HBc (total)", 350.0, 468.8), ("Anti-HDV total", 428.6, 468.0), ("HCV-RNA", 499.5, 469.3)): item(c, r, x, y)
    if fid == "influenza-v5":  # números das opções da pág. 2 lidos como campos
        campos[:] = [c for c in campos if not (c["p"] == 1 and c["n"] and c["n"] < 44)]
        c = por[47]; c["opcoes"] = [["1", "Positivo"], ["2", "Negativo"], ["3", "Inconclusivo"], ["4", "Não realizado"]]
        for i in c["itens"]:
            if i["rotulo"].startswith("4-"): i.update(rotulo="Se positivo para influenza A, qual subtipo", opcoes=[["1", "Influenza A(H1N1)pdm09"], ["2", "Influenza A/H1 sazonal"], ["3", "Influenza A/H3 sazonal"], ["4", "Influenza A não subtipado"], ["5", "Influenza A/H3N2v"], ["6", "Outro subtipo"]])
            elif i["rotulo"].startswith("Influenza B"): i["rotulo"] = "Influenza B"
        item(c, "Influenza A", 45.2, 222.2)
        for i in por[46]["itens"]:
            if i["rotulo"].startswith("Tipo de RT"): i.update(rotulo="Tipo de RT-PCR", opcoes=[["1", "Convencional"], ["2", "Em tempo real"]])
        for e in por[46]["extras"]:
            if e["rotulo"] == "método": e["rotulo"] = "Data do resultado: outro método"
    if fid == "surto-dta-v5": campos[:] = [c for c in campos if not (c["n"] is None and c["p"] == 1)]
    if fid == "febre-tifoide-v5":
        for i in por[47]["itens"]:
            if i["rotulo"].startswith("Outro"): i["rotulo"] = "Outro"
    if fid == "botulismo-v5":
        for i in por[60]["itens"]:
            i["opcoes"] = SIM_NAO if i["caixa"][0] < 230 else [["1", "Presença de toxina"], ["2", "Ausência de toxina"], ["3", "Inconclusivo"], ["4", "Não realizado"]]
    if fid == "exantematica-v5":
        next(i for i in por[48]["itens"] if i["caixa"][1] < 140)["opcoes"] = [["1", "Dengue"], ["2", "Parvovírus B19"], ["3", "Herpes vírus 6"], ["4", "Outras"]]

# número impresso duas vezes, que sai emendado no texto do PDF
NUMEROS = {("notificacao-individual-v5", "241"): "24", ("pfa-v5", "2121"): "21"}

def ajustar(fid, c):
    fora = REMOVER.get((fid, c["n"]))
    if fora and c.get("itens"):
        c["itens"] = [i for i in c["itens"] if not any(abs(i["caixa"][0] - x) < 2 and abs(i["caixa"][1] - y) < 2 for x, y in fora)]
        if len(c["itens"]) == 1:
            i = c.pop("itens")[0]; c.update(tipo="opcao", caixa=i["caixa"])
    if c["p"] == 0 or fid != "influenza-v5" or (c["n"] or 0) >= 44:  # a pág. 2 da influenza recomeça a contagem
        c.update(AJUSTES.get((fid, c["n"]), {}))
        for k in [k for k, v in c.items() if v is None and k in ("comum", "casas", "yc", "extras", "itens", "opcoes", "caixa", "par")]: del c[k]
    if c.get("comum") == "sexo": c["rotulo"] = "Sexo"
    if c.get("comum") == "agravo": c["rotulo"] = "Agravo/doença"
    c["rotulo"] = c["rotulo"].replace("Sinomas", "Sintomas").replace("Data do Notificação", "Data da Notificação")
    nr = norm(c["rotulo"]); ex = c.get("extras") or []
    if c["tipo"] == "texto" and re.search(r"\bdata\b", nr):  # "Se óbito, data", "1ª dose - data da aplicação"
        g = next((e for e in ex if len(e.get("casas") or []) == 8), None)
        if len(c.get("casas") or []) == 7: c["casas"] = c["casas"] + [round(c["casas"][-1] + 14.2, 1)]  # falta o último risco
        if len(c.get("casas") or []) == 8: c["tipo"] = "data"
        elif g and "casas" not in c:
            c.update(tipo="data", casas=g["casas"], yc=g["y"]); ex.remove(g)
            if not ex: c.pop("extras", None)
    ex = c.get("extras") or []
    if c["tipo"] == "texto" and "casas" not in c and len(ex) == 1 and ex[0].get("casas") and not c.get("comum") \
       and (nr.startswith("diagnostico especifico") or not re.search(r"cod|cid|fone", norm(ex[0]["rotulo"]))) and not re.match(r"(municipio|unidade|local|nome|instituicao)", nr):
        if nr.startswith("diagnostico especifico"): c["rotulo"] += " (CID-10)"
        c.update(casas=ex[0]["casas"], yc=ex[0]["y"]); c.pop("extras")
    # o pente no canto direito é o código, não o nome
    if c["tipo"] == "texto" and c.get("casas") and re.match(r"(municipio|unidade|local|nome|instituicao)", nr) and c["casas"][0] - c["x"] > 100:
        c["extras"] = (c.get("extras") or []) + [{"id": f"{c['id']}_cod", "rotulo": "Código", "casas": c.pop("casas"), "y": c.pop("yc")}]
    gradear(fid, c)
    casas = c.get("casas")
    if c.get("comum") == "nascimento" and casas and len(casas) == 7:  # 1º risco escondido sob o número
        c["casas"] = [round(casas[0] - (casas[2] - casas[0]) / 2, 1)] + casas
    for o in c.get("opcoes") or []:  # "9 - Ignorado Febre ..." = legenda seguida dos itens
        if c["tipo"] == "grupo":
            for k in ("Sim", "Não", "Ignorado"):
                if o[1].startswith(k + " ") and not o[1].startswith(("Não se", "Não realiz", "Não reag", "Não detec")): o[1] = k
    return c

def quadrados(p):
    out = []
    for r in p.rects + p.curves:
        if 6.5 <= r["width"] <= 21 and 6.5 <= r["height"] <= 17 and 0.6 < r["width"] / r["height"] < 1.7:
            q = (r["x0"], r["top"], r["x1"], r["bottom"])
            if not any(abs(q[0] - o[0]) < 5 and abs(q[1] - o[1]) < 5 for o in out):
                out.append(q)
    return out

def linhas(ws, tol=3.2):
    ls = []
    for w in sorted(ws, key=lambda w: (w["top"] + w["bottom"]) / 2):
        c = (w["top"] + w["bottom"]) / 2
        if ls and abs(ls[-1][0] - c) <= tol:
            ls[-1][1].append(w)
        else:
            ls.append([c, [w]])
    return [(c, sorted(l, key=lambda w: w["x0"])) for c, l in ls]

def texto(ws):
    return re.sub(r"\s+", " ", " ".join(w["text"] for w in ws)).strip()

def limpar(s):
    s = re.sub(r"[_|]+", " ", s)
    return re.sub(r"\s+", " ", s).strip(" -–:;,.")

COD = re.compile(r"(?:(?<=\s)|^)(\d{1,2})\s?[-–.]\s?(?=[^\s\d.,]|\d+\s?[ºªo°])")
def opcoes_de(t):
    m = list(COD.finditer(t))
    out, vistos = [], set()
    for i, a in enumerate(m):
        rot = limpar(t[a.end(): m[i + 1].start() if i + 1 < len(m) else len(t)])[:90]
        if rot and a.group(1) not in vistos:
            vistos.add(a.group(1)); out.append([a.group(1), rot])
    return out, (m[0].start() if m else len(t))

def pentes(marcas):
    """Agrupa riscos verticais em pentes e devolve o centro de cada casa."""
    grupos = []
    for x, y in sorted(marcas):
        for g in grupos:
            if abs(g[-1][1] - y) < 10 and abs(x - g[-1][0]) <= 3:
                break
            if abs(g[-1][1] - y) < 10 and 3 < x - g[-1][0] < 24:
                g.append((x, y)); break
        else:
            grupos.append([(x, y)])
    out = []
    for g in grupos:
        xs = [a for a, _ in g]
        s = statistics.median([b - a for a, b in zip(xs, xs[1:])]) if len(xs) > 1 else 12
        if s < 6: continue
        cs = [xs[0] - s / 2] + [(a + b) / 2 for a, b in zip(xs, xs[1:])] + [xs[-1] + s / 2]
        out.append({"casas": [round(c, 1) for c in cs], "y": round(statistics.mean(y for _, y in g), 1)})
    # data desenhada em três pedaços (dd | mm | aaaa)
    out.sort(key=lambda g: (round(g["y"] / 4), g["casas"][0]))
    for a in list(out):
        if a not in out or len(a["casas"]) != 2: continue
        viz = lambda o, n: next((g for g in out if len(g["casas"]) == n and abs(g["y"] - o["y"]) < 3 and 8 < g["casas"][0] - o["casas"][-1] < 24), None)
        b = viz(a, 2); d = viz(b, 4) if b else None
        if d: a["casas"] = a["casas"] + b["casas"] + d["casas"]; out.remove(b); out.remove(d)
    return out

def ler(args):
    fid, pdf = args
    campos, paginas, carimbo, obs = [], [], None, None
    ultimo = 0
    with pdfplumber.open(pdf) as doc:
        for pi, p0 in enumerate(doc.pages):
            p = p0.dedupe_chars(tolerance=1.5)
            W, H = float(p.width), float(p.height)
            paginas.append([round(W, 1), round(H, 1)])
            ws = p.extract_words(extra_attrs=["size", "fontname"], x_tolerance=1.6, keep_blank_chars=False)
            for w in ws: w["text"] = NUMEROS.get((fid, w["text"]), w["text"]) if pi == 0 else w["text"]
            sq = quadrados(p)
            dentro = lambda w, q: q[0] - 2.5 <= w["x0"] and w["x1"] <= q[2] + 2.5 and q[1] - 3 <= (w["top"] + w["bottom"]) / 2 <= q[3] + 3
            nums = []
            for w in ws:
                if w["text"].isdigit() and 1 <= int(w["text"]) <= 120:
                    q = next((q for q in sq if dentro(w, q)), None)
                    if q: nums.append((int(w["text"]), q, w))
            if not nums:  # ficha de SRAG: "11. Gestante", sem quadradinho
                for w in ws:
                    m = re.match(r"^(\d{1,2})[.]?$", w["text"])
                    seg = [o for o in ws if o is not w and abs(o["top"] - w["top"]) < 4 and 0 <= o["x0"] - w["x1"] < 8]
                    ant = [o for o in ws if o is not w and abs(o["top"] - w["top"]) < 4 and 0 <= w["x0"] - o["x1"] < 6]
                    if m and w["text"].endswith(".") and seg and (seg[0]["text"][:1].isupper() or seg[0]["text"][:1] == "(") and not ant:
                        nums.append((int(m.group(1)), (w["x0"] - 1, w["top"] - 1, w["x1"], w["bottom"] + 1), w))
            # números cujo quadrado não é um retângulo simples: completa a sequência
            tenho = {n for n, _, _ in nums}
            teto = max(tenho) if tenho else 0
            tam = statistics.median([w["size"] for _, _, w in nums]) if nums else 8
            for w in ws:
                t = w["text"]
                if t.isdigit() and int(t) not in tenho and ultimo < int(t) <= teto and abs(w["size"] - tam) < 1.2:
                    ant = [q for n, q, _ in nums if n == int(t) - 1]; prox = [q for n, q, _ in nums if n == int(t) + 1]
                    ref = (ant or [None])[0], (prox or [None])[0]
                    ok = any(r and abs(r[1] - w["top"]) < 45 for r in ref)
                    # à esquerda não pode haver texto colado (senão é "1 - Sim")
                    colado = any(o is not w and abs(o["top"] - w["top"]) < 3 and (0 <= w["x0"] - o["x1"] < 4 or (0 <= o["x0"] - w["x1"] < 5 and o["text"][0] in "-–/ªº")) for o in ws)
                    if ok and not colado:
                        nums.append((int(t), (w["x0"] - 3, w["top"] - 2, w["x1"] + 3, w["bottom"] + 2), w)); tenho.add(int(t))
            # dedupe: fica o primeiro de cima para baixo
            vistos, base = set(), []
            for n, q, w in sorted(nums, key=lambda a: (a[1][1], a[1][0])):
                if n in vistos: continue
                vistos.add(n); base.append((n, q, w))
            nums = base
            idnums = {id(w) for _, _, w in nums}
            rodape = min([w["top"] for w in ws if w["top"] > H * 0.9 and re.match(r"(SVS|SVS/|Sinan|MR)", w["text"])] or [H - 28]) - 2
            fim_dir = min(W - 20, max([w["x1"] for w in ws] + [q[2] for q in sq]) + 6)
            cel = []
            for n, q, w in nums:
                dirs = [o[0] for m, o, _ in nums if m != n and abs(o[1] - q[1]) < 9 and o[0] > q[0] + 8]
                cel.append([n, q, (min(dirs) if dirs else fim_dir)])
            inv = next((l for c, l in linhas(ws) if any(norm(w["text"]) == "assinatura" for w in l)), None)
            topo_inv = min(w["top"] for w in inv) - 14 if inv else None
            if inv:
                a = next(w for w in inv if norm(w["text"]) == "assinatura")
                perto = [w for w in ws if abs(w["top"] - a["top"]) < 9 and w["x0"] < a["x0"]]
                nome = next((w for w in perto if norm(w["text"]) == "nome"), None)
                func = next((w for w in perto if norm(w["text"]).startswith("fun")), None)
                carimbo = {"p": pi, "assinatura": [round(a["x0"], 1), round(a["bottom"], 1)],
                           "nome": [round(nome["x0"], 1), round(nome["bottom"], 1)] if nome else None,
                           "unidade": next(([round(w["x0"], 1), round(w["bottom"], 1)] for w in ws if norm(w["text"]).replace("/", " ").startswith("municipio") and 5 < a["top"] - w["top"] < 60), None),
                           "funcao": [round(func["x0"], 1), round(func["bottom"], 1)] if func else None}
            # área pautada de observações
            for w in ws:
                if obs is None and re.match(r"^(observacoes|observacao)$", norm(w["text"])) and w["top"] > 60:
                    ys = sorted({round(o["bottom"], 1) for o in p.rects + p.lines + p.curves if o["width"] > W * 0.6 and o["height"] < 32 and o["bottom"] > w["bottom"] + 4 and (not topo_inv or o["bottom"] < topo_inv - 8)})
                    ys = [y for i, y in enumerate(ys) if i == 0 or y - ys[i - 1] > 6]
                    if len(ys) > 2 and any(ys[0] - 12 < (o["top"] + o["bottom"]) / 2 < ys[0] and o["x0"] < W * 0.6 for o in ws): ys = ys[1:]
                    if len(ys) >= 2:
                        xs = [o["x0"] for o in p.rects + p.lines + p.curves if o["width"] > W * 0.6 and o["height"] < 32 and o["bottom"] > w["bottom"]]
                        obs = {"p": pi, "x": round(max(min(xs), 24) + 6, 1), "w": round(W * 0.84, 1), "linhas": ys[:20]}
            marcas = [((r["x0"] + r["x1"]) / 2, r["bottom"]) for r in p.rects + p.lines + p.curves if r["width"] < 3.6 and 2.5 < r["height"] < 15]
            marcas += [((c["x0"] + c["x1"]) / 2, c["bottom"] - 1) for c in p.chars if c["text"] == "|"]
            # risco no miolo do "quadrado" = pedaço de pente de data, não caixa
            sq = [q for q in sq if any(o is q for _, o, _ in nums) or not any(q[0] + 3 < x < q[2] - 3 and q[1] + 3 < y < q[3] + 1.5 for x, y in marcas)]
            usados_q = set()
            quadros = []
            for o in p.rects + p.curves:
                if 20 < o["width"] < 360 and 8 < o["height"] < 21 and o["top"] > 60:
                    b = (o["x0"], o["top"], o["x1"], o["bottom"])
                    if any(b[0] - 2 < (w["x0"] + w["x1"]) / 2 < b[2] + 2 and b[1] - 1 < (w["top"] + w["bottom"]) / 2 < b[3] + 1 and w["text"] != "/" for w in ws): continue
                    if any(b[0] < x < b[2] and b[1] - 3 < y < b[3] + 3 for x, y in marcas if b[0] + 3 < x < b[2] - 3): continue
                    if topo_inv and b[1] > topo_inv - 2: continue
                    if not o.get("stroke") or any(abs(b[0] - k[0]) < 4 and abs(b[1] - k[1]) < 4 for k in quadros): continue
                    if any(q[0] < b[2] and q[2] > b[0] and q[1] < b[3] and q[3] > b[1] for q in sq): continue
                    quadros.append(b)
            tit_inf = next((w["bottom"] for w in ws if norm(w["text"]) == "informacoes" and w["size"] > 9.5 and any(norm(o["text"]) == "complementares" and abs(o["top"] - w["top"]) < 2 for o in ws)), None)
            def cabecalho(b):  # nome da coluna: texto logo acima da 1ª linha da tabela
                col = [k for k in quadros if abs(k[0] - b[0]) < 5 and abs(k[2] - b[2]) < 8 and (not tit_inf or (k[1] > tit_inf) == (b[1] > tit_inf))]
                topo = min(k[1] for k in col)
                t = [w for w in ws if b[0] - 6 < (w["x0"] + w["x1"]) / 2 < b[2] + 6 and -2 < topo - w["bottom"] < 14]
                n_ = sorted(col, key=lambda k: k[1]).index(b) + 1
                h = limpar(texto(sorted(t, key=lambda w: (round(w["top"] / 4), w["x0"]))))
                return f"{h}, linha {n_}" if h and len(col) > 1 else h
            def de_quadro(b, palavras):
                esq = [w for w in palavras if w["x1"] <= b[0] + 3 and w["x0"] > b[0] - 95 and abs((w["top"] + w["bottom"] - b[1] - b[3]) / 2) < 6
                       and not any(k[2] < b[0] and k[0] > w["x0"] - 2 and abs(k[1] - b[1]) < 6 for k in quadros)
                       and not any(k is not b and w["x0"] > k[0] and w["x1"] < k[2] for k in quadros if abs(k[1] - b[1]) < 6)]
                tit = [w for w in palavras if "Bold" in w["fontname"] and w["x0"] > b[0] - 75 and w["x0"] < b[2] and 0 < b[1] - w["bottom"] < 110]
                if tit:
                    m = max(w["top"] for w in tit); tit = [w for w in tit if abs(w["top"] - m) < 3]
                r_ = limpar(texto(sorted(esq, key=lambda w: w["x0"]))); t_ = limpar(texto(sorted(tit, key=lambda w: w["x0"])))
                if not r_ or (tit_inf and b[1] > tit_inf and not r_[:1].isalpha()):
                    h = cabecalho(b)
                    if h: return {"rotulo": h[:80], "x": round(b[0] + 3, 1), "y": round(b[3] - 3, 1), "w": round(b[2] - b[0] - 6, 1)}
                return {"rotulo": (f"{t_}: {r_}" if t_ and r_ and t_ != r_ else r_ or t_ or "Resultado")[:80], "x": round(b[0] + 3, 1), "y": round(b[3] - 3, 1), "w": round(b[2] - b[0] - 6, 1)}
            livres = [q for q in sq if not any(o is q or (abs(o[0] - q[0]) < 6 and abs(o[1] - q[1]) < 6) for _, o, _ in nums)
                      and not any(dentro(w, q) for w in ws if w["text"] not in "|_")]
            for n, q, dir_ in sorted(cel, key=lambda c: c[0]):
                x0, y0 = q[0], q[1]
                abaixo = [o[1] for m, o, d in cel if o[1] > y0 + 9 and o[0] < dir_ - 6 and d > x0 + 6]
                y1 = min(abaixo) if abaixo else min(rodape, y0 + 150)
                if topo_inv and y0 < topo_inv < y1: y1 = topo_inv
                y1c = y1 - 1
                d = [w for w in ws if id(w) not in idnums and x0 - 1 <= w["x0"] < dir_ - 2 and y0 - 6 <= (w["top"] + w["bottom"]) / 2 < y1c - 2]
                ls = linhas([w for w in d if w["text"].strip("|_ ")])
                cx = [b for b in livres if (x0 - 4 if b[1] > q[3] - 2 else x0 + 6) <= b[0] < dir_ - 1 and y0 - 6 <= (b[1] + b[3]) / 2 < y1c]
                pt = pentes([m for m in marcas if x0 + 3 < m[0] < dir_ - 3 and y0 + 3 < m[1] <= y1 + 3
                             and not any(b[0] - 2 <= m[0] <= b[2] + 2 and b[1] - 2 <= m[1] <= b[3] + 2 for b in sq)])
                corpo = " ".join(texto(l) for _, l in ls)
                ops, ini = opcoes_de(corpo)
                # rótulo: primeira linha até a primeira caixa/opção
                # (a linha na altura do número; textos do campo de cima podem invadir a célula)
                cy0 = (q[1] + q[3]) / 2
                alt = [i for i, (cc, _) in enumerate(ls) if abs(cc - cy0) < 6]
                k = min(alt, key=lambda i: abs(ls[i][0] - cy0)) if alt else 0
                prim = ls[k][1] if ls else []
                rot = []
                for w in prim:
                    if any(b[0] < w["x0"] and b[1] - 4 < (w["top"] + w["bottom"]) / 2 < b[3] + 4 for b in cx): break
                    if rot and w["x0"] - rot[-1]["x1"] > 28: break
                    rot.append(w)
                rotulo = texto(rot)
                m = COD.search(rotulo)
                if m and m.start() > 2: rotulo = rotulo[:m.start()]
                rotulo = limpar(re.sub(r"^\(ou\)\s*", "", rotulo))[:110] or f"Campo {n}"
                if len(ls) > k + 1 and not norm(rotulo).startswith("data") and not ops:
                    seg = limpar(texto(ls[k + 1][1]))
                    if norm(seg).startswith("data") and len(seg) < 45: rotulo = f"{seg} ({rotulo})"
                nr = norm(rotulo)
                comum = next((c for c, rx in COMUNS if re.search(rx, nr)), None) if n <= 45 and pi == 0 else None
                if nr == "uf" and n <= 25: comum = "uf_notificacao" if n <= 6 else "uf"
                if comum and any(c.get("comum") == comum for c in campos): comum = None
                c = {"id": f"c{n}", "n": n, "rotulo": rotulo, "p": pi}
                if comum: c["comum"] = comum
                base_y = min(y1c - 4, y0 + 20) if y1c - y0 < 34 else y0 + 24
                c["x"], c["y"], c["w"] = round(x0 + 5, 1), round(base_y, 1), round(dir_ - x0 - 10, 1)
                itens = []
                ordem = sorted(cx, key=lambda b: (round(b[1] / 7), b[0]))
                pares = {}
                for a, b in zip(ordem, ordem[1:]):  # duas caixas coladas = um código de 2 dígitos
                    if abs(a[1] - b[1]) < 3 and -2 < b[0] - a[2] < 3 and a not in pares.values(): pares[a] = b
                cx = [b for b in cx if b not in pares.values()]
                for i, b in enumerate(sorted(cx, key=lambda b: (round(b[1] / 7), b[0]))):
                    cy = (b[1] + b[3]) / 2
                    lim = min([o[0] for o in cx if o[0] > b[2] and abs((o[1] + o[3]) / 2 - cy) < 8] + [dir_])
                    r = [w for w in d if b[2] - 1 <= w["x0"] < lim - 1 and abs((w["top"] + w["bottom"]) / 2 - cy) < 7.5]
                    corte = []
                    for w in sorted(r, key=lambda w: (round(w["top"] / 5), w["x0"])):
                        corte.append(w)
                    itens.append({"rotulo": limpar(texto(corte))[:80], "caixa": [round((b[0] + b[2]) / 2, 1), round(cy, 1)]})
                    if b in pares:
                        o = pares[b]; itens[-1]["par"] = round((o[0] + o[2]) / 2, 1)
                if comum == "idade" and cx:
                    c.update(tipo="idade", caixa=itens[0]["caixa"])
                    if pt: c["casas"] = pt[0]["casas"]; c["yc"] = pt[0]["y"]
                elif len(itens) == 1:
                    c.update(tipo="opcao", caixa=itens[0]["caixa"], **({"par": itens[0]["par"]} if "par" in itens[0] else {}), opcoes=OPCOES.get(comum) or ops)
                elif nr.startswith("data") and len(itens) == 4 and all("par" in i for i in itens):
                    c.update(tipo="data", casas=[x for i in itens for x in (i["caixa"][0], i["par"])], yc=round(itens[0]["caixa"][1] + 4, 1))
                elif len(itens) > 1:
                    # caixas sem rótulo próprio + lista única = campo de múltipla escolha
                    c.update(tipo="grupo", opcoes=ops or None)
                    c["itens"] = [dict(id=f"c{n}_{i+1}", **{**it, "rotulo": it["rotulo"] or f"Caixa {i+1}"}) for i, it in enumerate(itens)]
                elif "data" in nr.split()[:2] or nr.startswith("data"):
                    c["tipo"] = "data"
                    dt = next((g for g in pt if len(g["casas"]) >= 7), None)
                    if not dt and pt:  # pente partido: junta as casas da mesma linha
                        junta = sorted({x for g in pt for x in g["casas"]})
                        junta = [x for i, x in enumerate(junta) if i == 0 or x - junta[i - 1] > 7]
                        if 7 <= len(junta) <= 10: dt = {"casas": junta, "y": pt[0]["y"]}; pt = [dt]
                    if dt: c["casas"], c["yc"] = dt["casas"][:8], dt["y"]
                else:
                    c["tipo"] = "texto"
                    if comum in ("cns", "cep", "telefone") and pt:
                        g = max(pt, key=lambda g: len(g["casas"]))
                        if comum == "cep":
                            t_ = sorted({x for k in pt for x in k["casas"]}); pt = [g]
                            if len(t_) >= 8: g["casas"] = t_[:5] + t_[-3:]
                        c["casas"], c["yc"] = g["casas"], g["y"]
                if (comum in ("uf", "uf_notificacao") or nr == "uf") and pt and len(pt[0]["casas"]) == 2 and abs(pt[0]["y"] - y0) < 30:
                    c["casas"], c["yc"] = pt[0]["casas"], pt[0]["y"]
                # pentes extras (códigos IBGE/CNES, datas dentro de grupos) e linhas "Outro ____"
                usados = c.get("yc"), (c.get("casas") or [None])[0]
                ext = []
                qd = [b for b in quadros if not (tit_inf and b[1] > tit_inf > y0) and x0 < b[0] < dir_ - 5 and y0 + 8 < b[1] < y1c]
                usados_q.update(qd)
                ext += [de_quadro(b, d) for b in sorted(qd, key=lambda b: (round(b[0] / 40), b[1]))]
                sos = [g for g in pt if len(g["casas"]) == 2]
                if not nr.startswith(("tempo", "antibioticos utilizados", "localizacao do lpi")) and (c["tipo"] == "opcao" or (c["tipo"] == "grupo" and len(sos) < 3)): pt = [g for g in pt if g not in sos]
                for g in pt:
                    if (g["y"], g["casas"][0]) == usados or len(g["casas"]) < 2: continue
                    if comum in ("idade", "uf", "uf_notificacao", "sexo", "zona"): continue
                    a, b = g["casas"][0] - 8, g["casas"][-1] + 8
                    esq = [w for w in d if w["x1"] <= a + 6 and abs(w["bottom"] - g["y"]) < 9 and w["x0"] > a - 85 and w["text"].strip("|_")]
                    cima = [w for w in d if w["x0"] < b and w["x1"] > a and 4 < g["y"] - w["bottom"] < 20 and w["text"].strip("|_")]
                    r = limpar(texto(sorted(cima or esq, key=lambda w: w["x0"])))
                    if cima and esq and len(cx): r = limpar(texto(esq) + " · " + texto(cima))
                    if len(cx) == 0 and not cima and not esq and c["tipo"] in ("texto", "data") and "casas" not in c:
                        c["casas"], c["yc"] = g["casas"], g["y"]; continue
                    if r == rotulo and c["tipo"] == "texto" and "casas" not in c:
                        c["casas"], c["yc"] = g["casas"], g["y"]; continue
                    ext.append({"rotulo": r[:80] or "Complemento", "casas": g["casas"], "y": g["y"]})
                und = sorted([w for w in p.chars if w["text"] == "_" and x0 < w["x0"] < dir_ and y0 < w["bottom"] < y1c + 3], key=lambda c: (round(c["bottom"] / 3), c["x0"]))
                corr = []
                for ch in und:
                    if corr and abs(corr[-1][-1]["bottom"] - ch["bottom"]) < 3 and ch["x0"] - corr[-1][-1]["x1"] < 3: corr[-1].append(ch)
                    else: corr.append([ch])
                for r in corr:
                    if len(r) < 4: continue
                    a, b, y = r[0]["x0"], r[-1]["x1"], r[0]["bottom"]
                    esq = [w for w in d if w["x0"] < a and w["x0"] > a - 90 and abs(w["bottom"] - y) < 4]
                    if esq: 
                        cxs = [o[2] for o in sq if o[2] < a + 2 and abs((o[1] + o[3]) / 2 - y + 4) < 8]
                        if cxs: esq = [w for w in esq if w["x0"] >= max(cxs) - 2]
                    ext.append({"rotulo": (limpar(texto(esq)) or "Especificar")[:80], "x": round(a, 1), "y": round(y - 1.5, 1), "w": round(b - a, 1)})
                if ext: c["extras"] = [dict(id=f"c{n}_e{i+1}", **e) for i, e in enumerate(ext[:30])]
                campos.append(c)
            soltos = [b for b in quadros if b not in usados_q and (not nums or b[1] > min(q[1] for _, q, _ in nums))]
            if soltos:
                campos.append({"id": f"x{pi+1}", "n": None, "rotulo": "Informações complementares", "p": pi, "tipo": "quadros",
                               "extras": [dict(id=f"x{pi+1}_e{i+1}", **de_quadro(b, ws)) for i, b in enumerate(sorted(soltos, key=lambda b: (round(b[1] / 8), b[0]))[:30])]})
            if nums: ultimo = max(ultimo, max(n for n, _, _ in nums))
    campos = [ajustar(fid, c) for c in campos]
    acrescentar(fid, campos)
    fora = {"influenza-v5": [(409.3, 774.9), (279.7, 805.4), (531.5, 387.1), (244.7, 449.2)], "violencia-v5": [(426.0, 751.2)]}.get(fid, [])
    for c in campos:
        for e in list(c.get("extras") or []):
            if any(abs((e.get("x") or 0) - x) < 1 and abs(e["y"] - y) < 1 for x, y in fora): c["extras"].remove(e)
            elif fid == "botulismo-v5" and "Local de Consumo" in e["rotulo"]: e["rotulo"] = "Local de consumo"
            elif fid == "botulismo-v5" and "Tipo de Alimento" in e["rotulo"]: e["rotulo"] = "Tipo de alimento"
            elif fid == "pfa-v5" and e["rotulo"].startswith("3 N"): e["rotulo"] = "Nº de células/mm³" + e["rotulo"][-9:]
            elif fid == "pfa-v5" and abs((e.get("x") or 0) - 59) < 1 and 380 < e["y"] < 410: e.update(rotulo=f"Líquor: data da coleta, linha {1 if e['y'] < 395 else 2}")
        if c.get("extras") == []: c.pop("extras")
    for c in campos:  # rótulos repetidos ganham número; quantidade de tempo ganha nome
        ex = c.get("extras") or []; nomes = [e["rotulo"] for e in ex]; vistos = {}
        for e in ex:
            r = e["rotulo"]
            if r == "Complemento": e["rotulo"] = "Tempo (quantidade)" if c["rotulo"].startswith("Tempo") else "Complemento do número"
            if nomes.count(r) > 1: vistos[r] = vistos.get(r, 0) + 1; e["rotulo"] += f" ({vistos[r]})"
    # número repetido em outra página (anexos) ganha id próprio
    ids = {}
    for c in campos:
        k = c["id"]; ids[k] = ids.get(k, 0) + 1
        if ids[k] > 1:
            suf = f"_{ids[k]}"
            c["id"] += suf
            for i in c.get("itens", []) + c.get("extras", []): i["id"] += suf
    # quadros em que nome, função e unidade ficam em outra linha
    if fid == "aids-adulto-v5": carimbo.update(nome=[59, 430.5], funcao=[353, 432], unidade=None)
    if fid == "aids-crianca-v5": carimbo.update(nome=[60.6, 766], funcao=[288, 766], unidade=None)
    if fid == "influenza-v5": carimbo["unidade"] = [278, 769]
    if fid == "sifilis-congenita": carimbo["unidade"] = [57.9, 441]
    return fid, {"id": fid, "paginas": paginas, "campos": campos, "carimbo": carimbo, "observacoes": obs}

def main():
    origem = Path(sys.argv[1])
    lista = json.load(open(RAIZ / "scripts/nvh/fichas-sinan.json", encoding="utf-8"))
    pub = RAIZ / "public/sinan"; (pub / "campos").mkdir(parents=True, exist_ok=True)
    unicos = {f["arquivo"]: f["pdf"] for f in lista}
    with ProcessPoolExecutor() as ex:
        res = dict(ex.map(ler, [(a, str(origem / o)) for a, o in unicos.items()]))
    for a, o in unicos.items():
        shutil.copy(origem / o, pub / f"{a}.pdf")
        json.dump(res[a], open(pub / "campos" / f"{a}.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    idx = [{k: f.get(k) for k in ("id", "nome", "cid", "prazo", "grupo", "arquivo")} | {"campos": len(res[f["arquivo"]]["campos"])} for f in lista]
    d = RAIZ / "src/modules/nvh/data"; d.mkdir(parents=True, exist_ok=True)
    json.dump(idx, open(d / "fichas.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for a, r in res.items():
        ns = sorted(c["n"] for c in r["campos"] if c["n"])
        falta = sorted(set(range(1, max(ns or [0]) + 1)) - set(ns))
        com = {c.get("comum") for c in r["campos"]}
        print(a, len(ns), "faltam", falta, "carimbo", bool(r["carimbo"]), "obs", len((r["observacoes"] or {}).get("linhas", [])), "sem comum:", [c for c in ("agravo", "data_notificacao", "paciente_nome", "nascimento", "sexo", "municipio", "unidade_nome", "data_sintomas", "mae_nome", "telefone") if c not in com])

if __name__ == "__main__":
    main()
