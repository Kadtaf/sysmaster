"""Contrat du service IA. Les noms suivent packages/contracts (camelCase côté JSON)."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

RiskLevel = Literal["none", "low", "medium", "high", "critical"]
RISK_ORDER: list[RiskLevel] = ["none", "low", "medium", "high", "critical"]
# Langue de la personne : celle de ce que le modèle écrit pour elle. Les consignes restent en français.
Language = Literal["fr", "en"]
Platform = Literal[
    "windows",
    "linux",
    "macos",
    "ios",
    "ipados",
    "android",
    "network",
    "cloud",
    "security",
    "devops",
    "docker",
    "kubernetes",
    "postgresql",
    "mysql",
    "software",
    "cross_platform",
]


class Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


# --------------------------------------------------------------------------- Ce que produit le modèle
class DraftStep(BaseModel):
    """Une étape : toujours le pourquoi avant le comment (règle « comprendre avant d'exécuter »)."""

    title: str
    why: str = Field(description="Pourquoi cette étape : ce qu'elle vérifie ou corrige. Jamais vide.")
    how: str = Field(description="Comment la réaliser, en Markdown court.")
    command: str | None = Field(default=None, description="Commande exacte, ou null si l'étape n'en a pas.")
    shell: str | None = Field(default=None, description="bash, powershell, cmd… ou null.")
    when: str = Field(description="Dans quel cas faire cette étape, et quand ne pas la faire.")
    risk: RiskLevel
    risk_note: str = Field(description="Ce qui peut mal tourner, ou « aucun : lecture seule ».")
    alternatives: list[str] = Field(default_factory=list)


class DraftAnswer(BaseModel):
    """Format imposé au modèle (structured outputs)."""

    summary: str = Field(description="La réponse en une ou deux phrases.")
    explanation: str = Field(description="Le pourquoi : le mécanisme en jeu, en Markdown, adapté au niveau.")
    steps: list[DraftStep] = Field(default_factory=list)
    source_refs: list[int] = Field(default_factory=list, description="Numéros des documents [n] du contexte réellement utilisés.")
    check_questions: list[str] = Field(default_factory=list, description="Une ou deux questions pour vérifier la compréhension.")
    out_of_scope: bool = Field(default=False, description="Vrai si la question sort de l'informatique système et réseau.")


class DraftSymptom(BaseModel):
    code: str = Field(description="Code exact d'un symptôme du catalogue fourni. Jamais un code inventé.")
    quote: str = Field(description="Passage recopié mot pour mot du texte de l'utilisateur qui montre ce symptôme.")


class DraftLogFinding(BaseModel):
    summary: str = Field(description="Ce que la ligne de journal indique, en une phrase, dans la langue demandée.")
    quote: str = Field(description="La ligne (ou le fragment) recopiée mot pour mot depuis le journal.")


class DraftSearchQuery(BaseModel):
    """Question reformulée pour la recherche de fiches : ce que la panne évoque, pas la réponse."""

    queries: list[str] = Field(
        default_factory=list,
        description="Une à trois requêtes de recherche courtes (2 à 8 mots), en français, avec les noms de "
        "commandes, de services ou de fichiers que la panne fait examiner. Liste vide si la question est déjà précise.",
    )


class DraftExtraction(BaseModel):
    """Format imposé au modèle pour l'extraction : il repère, il ne conclut pas (le moteur de déduction décide)."""

    symptoms: list[DraftSymptom] = Field(default_factory=list)
    log_findings: list[DraftLogFinding] = Field(default_factory=list, description="Au plus 5 lignes de journal significatives.")


class DraftScreenshot(BaseModel):
    """Lecture d'une capture d'écran : ce qui est écrit, puis ce que l'on voit. Pas de cause : le moteur décide."""

    visible_text: str = Field(
        description="Le texte lisible de la capture, recopié mot pour mot, une ligne par ligne affichée. "
        "Codes d'erreur exacts. Chaîne vide s'il n'y a aucun texte lisible."
    )
    description: str = Field(
        description="Ce que montre la capture en une à trois phrases, dans la langue demandée : application ou fenêtre, "
        "type de message (erreur, avertissement, écran bleu…), éléments visuels utiles (icône, barre de progression). "
        "Sans deviner la cause ni proposer de solution."
    )
    is_screenshot: bool = Field(description="Faux si l'image n'est pas une capture ou une photo d'écran.")


# --------------------------------------------------------------------------- Ce que renvoie le service
class Source(Camel):
    ref: int
    title: str
    url: str
    kind: Literal["kb_command", "official_doc"]
    slug: str | None = None
    # Mention de licence de la documentation officielle (CC BY… exige l'attribution).
    attribution: str | None = None


class Step(Camel):
    title: str
    why: str
    how: str
    command: str | None
    shell: str | None
    when: str
    risk: RiskLevel
    risk_note: str
    alternatives: list[str]
    # Garde-fous appliqués après le modèle (docs/01 §8.3) :
    masked_until_risks_read: bool
    copy_allowed: bool
    flagged_by: list[str] = Field(default_factory=list, description="Motifs destructifs détectés par le service.")


class Answer(Camel):
    summary: str
    explanation: str
    steps: list[Step]
    sources: list[Source]
    check_questions: list[str]
    verified: bool
    out_of_scope: bool
    notes: list[str] = Field(default_factory=list, description="Corrections apportées par les garde-fous.")


class Turn(Camel):
    question: str
    summary: str


class AskRequest(Camel):
    question: str = Field(min_length=3, max_length=4000)
    platform: Platform | None = None
    level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    history: list[Turn] = Field(default_factory=list, max_length=6)
    language: Language = "fr"


class Usage(Camel):
    input_tokens: int = 0
    output_tokens: int = 0
    cache_read_tokens: int = 0
    cache_write_tokens: int = 0


class AskResponse(Camel):
    answer: Answer
    agent: str
    domain: str | None
    model: str
    usage: Usage
    latency_ms: int
    outcome: Literal["answered", "refused", "error"]


# --------------------------------------------------------------------------- Extraction de symptômes
class CatalogueSymptom(Camel):
    code: str = Field(max_length=64)
    label: str = Field(max_length=300)


class ExtractRequest(Camel):
    platform: Platform
    description: str = Field(default="", max_length=5000)
    evidence: str = Field(default="", max_length=100_000)
    catalogue: list[CatalogueSymptom] = Field(min_length=1, max_length=500)
    language: Language = "fr"


class ExtractedSymptom(Camel):
    code: str
    quote: str
    source: Literal["description", "evidence"]


class LogFinding(Camel):
    summary: str
    quote: str


class ExtractResponse(Camel):
    symptoms: list[ExtractedSymptom]
    log_findings: list[LogFinding]
    notes: list[str] = Field(default_factory=list, description="Éléments écartés par les garde-fous.")
    model: str
    usage: Usage
    latency_ms: int
    outcome: Literal["answered", "refused"]


# --------------------------------------------------------------------------- Lecture de captures d'écran
ImageMediaType = Literal["image/png", "image/jpeg", "image/webp"]
# Limite de l'API Anthropic par image (5 Mo une fois décodée) ; en base64, un tiers de plus.
SCREENSHOT_MAX_BYTES = 5 * 1024 * 1024


class ScreenshotRequest(Camel):
    platform: Platform
    media_type: ImageMediaType
    image_base64: str = Field(min_length=16, max_length=SCREENSHOT_MAX_BYTES * 4 // 3 + 4)
    language: Language = "fr"


class ScreenshotResponse(Camel):
    visible_text: str
    description: str
    is_screenshot: bool
    masked: dict[str, int] = Field(default_factory=dict, description="Données personnelles retirées de la réponse, par nature.")
    model: str
    usage: Usage
    latency_ms: int
    outcome: Literal["answered", "refused"]


# --------------------------------------------------------------------------- Génération de quiz
Difficulty = Literal["beginner", "intermediate", "advanced", "expert"]


class DraftChoice(BaseModel):
    id: str = Field(description="Lettre du choix : a, b, c…")
    text: str


QuizQuestionType = Literal["single", "multiple", "ordering", "command"]


class DraftQuestion(BaseModel):
    """Question proposée par le modèle, vérifiée par le service puis relue par une personne avant publication."""

    type: QuizQuestionType = Field(
        description="single : une seule bonne réponse ; multiple : plusieurs ; ordering : remettre des étapes dans l'ordre ; "
        "command : écrire une commande en lecture seule."
    )
    prompt: str = Field(description="L'énoncé, en Markdown court. Il porte sur le pourquoi, le quand ou les risques.")
    choices: list[DraftChoice] = Field(
        description="single/multiple : 3 à 5 choix plausibles. ordering : 3 à 6 étapes, DANS LE BON ORDRE. command : liste vide."
    )
    answer: list[str] = Field(
        description="single/multiple : identifiants des choix corrects. ordering : tous les identifiants, dans le bon ordre. "
        "command : 1 à 3 formes acceptées de la commande, sur une ligne chacune."
    )
    explanation: str = Field(description="Pourquoi la bonne réponse est juste, et pourquoi chaque autre choix est faux.")
    difficulty: Difficulty


class DraftQuiz(BaseModel):
    questions: list[DraftQuestion] = Field(default_factory=list)


class QuizRequest(Camel):
    title: str = Field(min_length=1, max_length=200)
    platform: Platform | None = None
    level: Difficulty = "beginner"
    text: str = Field(min_length=50, max_length=30_000, description="Contenu source (fiche ou leçon), seule base des questions.")
    count: int = Field(default=5, ge=1, le=10)


class QuizChoice(Camel):
    id: str
    text: str


class QuizQuestion(Camel):
    type: QuizQuestionType
    prompt_md: str
    choices: list[QuizChoice]
    answer: list[str]
    explanation: str
    difficulty: Difficulty


class QuizResponse(Camel):
    questions: list[QuizQuestion]
    notes: list[str] = Field(default_factory=list, description="Questions écartées par les vérifications.")
    model: str
    usage: Usage
    latency_ms: int
    outcome: Literal["answered", "refused"]


# --------------------------------------------------------------------------- Générateur de labs (agent 11)
LabCategory = Literal["windows", "linux", "macos", "docker", "network", "cyber", "cloud", "database"]


class DraftLab(BaseModel):
    """Format imposé au modèle. La machine et les vérifications sont des chaînes JSON : leur forme exacte
    (tables à clés libres) est vérifiée par l'API cœur, qui rejoue aussi la démarche sur le vrai simulateur."""

    slug: str = Field(
        description="Identifiant d'URL : minuscules, chiffres et tirets, préfixé par la catégorie (ex. linux-inodes-epuises)."
    )
    title: str = Field(description="Titre du lab, comme le titre d'un ticket d'incident.")
    brief_md: str = Field(description="Énoncé en Markdown : ce que voit l'utilisateur, ce qu'on attend. Jamais la cause.")
    objectives: list[str] = Field(description="2 à 4 objectifs d'apprentissage.")
    hints: list[str] = Field(description="3 ou 4 indices, du plus général au plus précis.")
    solution_md: str = Field(description="Cause, démarche, ce qu'il ne fallait pas faire, prévention. En Markdown.")
    machine_json: str = Field(description="La machine EN PANNE, objet JSON au format de l'exemple.")
    validators_json: str = Field(description='Tableau JSON des vérifications : [{"description": …, "check": {…}}].')
    walkthrough: list[str] = Field(description="Démarche de référence : commandes simulées, une par entrée, qui réparent la machine.")


class LabRequest(Camel):
    topic: str = Field(min_length=10, max_length=1000, description="L'incident à mettre en scène, en quelques phrases.")
    category: LabCategory
    difficulty: Difficulty = "beginner"
    example: str = Field(max_length=60_000, description="Un lab publié, en JSON : modèle de forme.")
    reference: str = Field(max_length=20_000, description="Commandes simulées et vérifications disponibles.")
    previous: str | None = Field(default=None, max_length=80_000, description="Proposition précédente, à corriger.")
    issues: list[str] = Field(default_factory=list, max_length=40, description="Problèmes relevés sur la proposition précédente.")


class LabDraftOut(Camel):
    slug: str
    title: str
    brief_md: str
    objectives: list[str]
    hints: list[str]
    solution_md: str
    machine: dict
    validators: list
    walkthrough: list[str]


class LabResponse(Camel):
    lab: LabDraftOut | None
    notes: list[str] = Field(default_factory=list, description="Problèmes de forme relevés par le service.")
    raw: str | None = Field(default=None, description="Proposition brute (JSON), pour une passe de correction.")
    model: str
    usage: Usage
    latency_ms: int
    outcome: Literal["answered", "refused"]
