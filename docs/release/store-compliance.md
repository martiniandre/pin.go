# Conformidade das Lojas e Guia de Lançamento (RNF-25)

## 1. Apple App Store (TestFlight e Produção)
- **Sign in with Apple (`RF-01`):** obrigatório sempre que Google ou e-mail estiverem disponíveis (`Guideline 4.8`).
- **Exclusão de conta no app (`RF-04`):** implementado em `Perfil → Excluir conta` (`Guideline 5.1.1(v)`).
- **App Privacy:** declarar dados de conta e bem-estar/hidratação com finalidade *App Functionality*, **Tracking = No**, **Linked to User = Yes** (sem compartilhamento com anúncios).
- **Aviso médico (`RF-32`):** exibido na Tela 4 (*Meta do dia*) e na Tela 14 (*Perfil*).
- **Assinaturas (`Guideline 3.1.2`):** preço, periodicidade, renovação automática, botão *Restaurar compras* e links públicos para Termos e Privacidade.
- **Small Business Program (15%):** solicitar antes de ativar o Premium.

### Subir build para TestFlight (EAS)
```bash
cd app
eas build --platform ios --profile preview
eas submit --platform ios --latest
```

## 2. Google Play Store (Teste Interno / Fechado e Produção)
- **Data Safety:** declarar conta e atividade no app (hidratação), criptografia em trânsito (HTTPS), opção de exclusão in-app + URL pública de exclusão, sem venda ou compartilhamento para anúncios.
- **Health Apps Declaration:** marcar categoria *Bem-estar / Hidratação* (não dispositivo médico, sem diagnóstico).
- **Teste fechado (contas pessoais novas):** recrutar pelo menos **12 testadores opt-in por 14 dias consecutivos** antes de solicitar acesso à produção.
- **Taxa de 15%:** habilitar o tier de 15% para o primeiro US$ 1M/ano no Play Console.

### Subir build para Teste Interno do Google Play (EAS)
```bash
cd app
eas build --platform android --profile preview
eas submit --platform android --latest
```
