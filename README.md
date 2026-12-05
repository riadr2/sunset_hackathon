# R13 · SUNSET — Patrimoine et occupation des salles (CDC PUI v6.0)

Module **R13** du PUI pour la **Faculte de Technologie — Universite Badji Mokhtar Annaba (UBMA, Sidi Amar)** :
referentiel unique des espaces, reservation sans conflit avec regles de priorite, calendrier temps reel (SSE),
declaration et suivi des pannes, API documentee (OpenAPI) pour R2/R6, registre hierarchique du patrimoine et rapports PDF/CSV.

## Lancement en une commande (Docker Compose)

```bash
docker compose -f deploy/docker-compose.yml up -d --build
```

- Application Web : http://localhost:5173
- API & Swagger OpenAPI : http://localhost:8000/docs
- Base PostgreSQL : localhost:5432 (sunset / sunset)

## Lancement local (developpement)

```bash
docker compose -f deploy/docker-compose.yml up -d db
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
python -m app.seed.cli
uvicorn app.main:app --reload --port 8000
# Terminal 2 :
cd frontend && npm install && npm run dev
```

## Comptes de demo (mot de passe : sunset-demo)

| Role | Identifiant | Profil | Pouvoirs R13 |
| :--- | :--- | :--- | :--- |
| A1 | etudiant@univ-annaba.dz | Etudiant | Reserve usage libre/reunion/evenement, declare une panne |
| A2 | mansouri@univ-annaba.dz | Enseignant | Reserve cours/rattrapage/examen/soutenance, declare une panne |
| A3 | benali@univ-annaba.dz | Personnel ATS | Gere fiches salles, valide reservations, planifie et cloture pannes |
| N1 | deptinfo@univ-annaba.dz | Chef de departement | Gere salles du departement, resout series W3, valide |
| N2 | doyen@univ-annaba.dz | Doyen (Faculte) | Arbitre conflits inter-departements |
| N3 | rectorat@univ-annaba.dz | Rectorat | Configure priorites, vue globale et rapports (2FA TOTP, secours SUNSET-R13-0001) |
| N4 | labo@univ-annaba.dz | Directeur de labo | Consulte et reserve pour son laboratoire (acces partiel) |

## Tests & Client R2 / R6

```bash
make -C backend test
python3 backend/scripts/demo_r2_r6_client.py
```

## Documentation

- docs/API.md — Contrat REST v1
- docs/SCHEMA.md — Schema relationnel & contrainte PostgreSQL RE-02
- docs/CDC_TRACEABILITY.md — Matrice CDC v6
- docs/RUNBOOK.md — Procedures d'exploitation
