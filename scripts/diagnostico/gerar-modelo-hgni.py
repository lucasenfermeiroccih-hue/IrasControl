"""
Gera o modelo HGNI do Diagnóstico Situacional (JSON) a partir da planilha
CHECKLIST_MESTRE_DIAGNOSTICO_SITUACIONAL_HGNI.xlsx.

Uso:  python3 -I scripts/diagnostico/gerar-modelo-hgni.py <planilha.xlsx> <saida.json>

Fonte de cada parte (nada é inventado):
- setores: aba 01_SETORES;
- domínios e requisitos: aba 02_CHECKLIST_MESTRE (ordem de aparição);
- grupos de aplicabilidade: código da coluna "Aplicabilidade" da aba 02,
  com o conjunto de setores tirado da aba 03_COLETA (que já traz a combinação
  setor × item aplicável);
- referências: aba 11_REFERENCIAS.
Peso: Crítica = 3, Alta = 2, Média = 1, Baixa = 1 (especificação do módulo).
"""
import collections
import json
import sys
import unicodedata

import openpyxl

PESOS = {"critica": 3, "alta": 2, "media": 1, "baixa": 1}


def norm(s):
    return unicodedata.normalize("NFC", str(s).strip()) if s is not None else None


def chave_crit(s):
    t = unicodedata.normalize("NFD", norm(s).lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


def main(origem, destino):
    wb = openpyxl.load_workbook(origem, read_only=True, data_only=True)
    setores_raw = list(wb["01_SETORES"].iter_rows(values_only=True))[1:]
    itens_raw = list(wb["02_CHECKLIST_MESTRE"].iter_rows(values_only=True))[1:]
    coleta = list(wb["03_COLETA"].iter_rows(values_only=True))[1:]
    refs_raw = list(wb["11_REFERENCIAS"].iter_rows(values_only=True))[1:]

    setores = []
    for i, s in enumerate(r for r in setores_raw if r[0]):
        setores.append({
            "code": norm(s[0]), "name": norm(s[1]), "macrogroup": norm(s[2]),
            "environmental_class": norm(s[3]), "source_note": norm(s[4]), "order": i + 1,
        })

    por_item = collections.defaultdict(set)
    for r in coleta:
        if r[8]:
            por_item[norm(r[8])].add(norm(r[4]))

    dominios, grupos, requisitos = [], {}, []
    for i, it in enumerate(r for r in itens_raw if r[0]):
        dom = norm(it[1])
        if dom not in [d["name"] for d in dominios]:
            dominios.append({"code": f"D{len(dominios) + 1:02d}", "name": dom, "order": len(dominios) + 1})
        crit = chave_crit(it[8])
        codigo_aplic = norm(it[9])
        conj = sorted(por_item[norm(it[0])])
        if codigo_aplic in grupos and grupos[codigo_aplic] != conj:
            raise SystemExit(f"Aplicabilidade {codigo_aplic} com conjuntos diferentes de setores")
        grupos[codigo_aplic] = conj
        requisitos.append({
            "code": norm(it[0]),
            "domain_code": next(d["code"] for d in dominios if d["name"] == dom),
            "subdomain": norm(it[2]), "question": norm(it[3]), "how_to_verify": norm(it[4]),
            "expected_evidence": norm(it[5]), "method": norm(it[6]), "reference": norm(it[7]),
            "criticality": crit, "weight": PESOS[crit], "applicability": codigo_aplic,
            "evidence_required": False, "is_active": norm(it[10]) == "Sim", "order": i + 1,
        })

    referencias = [
        {"code": norm(r[0]), "theme": norm(r[1]), "url": norm(r[2]), "note": norm(r[3])}
        for r in refs_raw if r[0]
    ]
    modelo = {
        "format": "iras-control/diagnosis-template@1",
        "template": {
            "code": "HGNI-DS", "name": "Diagnóstico Situacional HGNI", "version": 1,
            "description": "Instrumento mestre do HGNI: estrutura, processos, resultados, riscos e capacidade operacional.",
            "source": "CHECKLIST_MESTRE_DIAGNOSTICO_SITUACIONAL_HGNI.xlsx (gerado em 03/12/2026)",
        },
        "domains": dominios,
        "sectors": setores,
        "applicability_groups": [
            {"code": c, "rule": {"sector_codes": s}} for c, s in sorted(grupos.items())
        ],
        "requirements": requisitos,
        "references": referencias,
        "expected": {
            "domains": len(dominios), "sectors": len(setores), "requirements": len(requisitos),
            "sector_requirement_pairs": len(coleta),
        },
    }
    with open(destino, "w", encoding="utf-8") as f:
        json.dump(modelo, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(json.dumps(modelo["expected"], ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
