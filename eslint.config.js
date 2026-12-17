// Pemeriksaan kode (npm run periksa): menangkap variabel tak terdefinisi, impor/variabel tak terpakai, dan kesalahan Vue umum
import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import globals from 'globals'

export default [
  { ignores: ['dist/**', 'node_modules/**', 'apps-script/**', 'public/**'] },
  js.configs.recommended,
  ...vue.configs['flat/essential'],
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      'vue/multi-word-component-names': 'off',
      'vue/no-mutating-props': 'off', // pola sengaja: panel mengubah objek form f milik induk
      'no-empty': ['warn', { allowEmptyCatch: true }],
    },
  },
]
