import core from '../core/avatar.cjs';
import { runLambdaCompat } from '../core/adapter.mjs';
export default async request => runLambdaCompat(request, core);
