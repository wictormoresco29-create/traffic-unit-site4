import core from '../core/reference-officers.cjs';
import { runLambdaCompat } from '../core/adapter.mjs';
export default async request => runLambdaCompat(request, core);
