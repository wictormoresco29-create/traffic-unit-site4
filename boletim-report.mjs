import core from '../core/boletim-report.cjs';
import { runLambdaCompat } from '../core/adapter.mjs';
export default async request => runLambdaCompat(request, core);
