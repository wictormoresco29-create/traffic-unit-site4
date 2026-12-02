import core from '../core/aduana-report.cjs';
import { runLambdaCompat } from '../core/adapter.mjs';
export default async request => runLambdaCompat(request, core);
