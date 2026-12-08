# Fonte sanitizada para análise / handoff

Esta cópia deriva do snapshot de produção de 08/10/2026 e foi criada apenas para entregar o código a outra IA/desenvolvedor sem propagar segredos literais detectados.

Alterações feitas nesta cópia:
- PGPASSWORD substituído por placeholder;
- MA_VOICE_INTERNAL_TOKEN movido para placeholder de variável de ambiente;
- senhas literais de testes substituídas por placeholder;
- `.git`, builds, storage, uploads e cópias de backup foram removidos.

**Não use esta cópia diretamente para deploy.** Ela é para leitura/análise. A produção real deve receber segredos via ambiente/secret store e mudanças validadas em homologação.
