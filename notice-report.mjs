import core from '../core/notice-report.cjs';
import { runLambdaCompat } from '../core/adapter.mjs';
export default async request => runLambdaCompat(request, core);
