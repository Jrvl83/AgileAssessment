const { copyFileSync } = require('fs');
copyFileSync('assessment-config.js', 'functions/assessment-config.js');
copyFileSync('assessment-scoring.cjs', 'functions/assessment-scoring.cjs');
copyFileSync('legal-config.cjs', 'functions/legal-config.cjs');
