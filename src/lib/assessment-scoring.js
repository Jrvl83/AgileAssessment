// Reexporta el cálculo de puntajes (fuente única en CommonJS, compartida con las Cloud Functions).
import scoring from '../../assessment-scoring.cjs';

export const { calcResults, buildResponseDoc, getLevel } = scoring;
