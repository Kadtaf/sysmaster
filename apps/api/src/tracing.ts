// Importé en tout premier par main.ts : les instrumentations doivent être en place
// avant le chargement d'Express, de Nest et de pg. Sans collecteur configuré, ne fait rien.
import { startTracing } from './shared/observability/tracing';

startTracing();
