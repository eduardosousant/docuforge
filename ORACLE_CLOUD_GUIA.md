# Guia Passo a Passo: Colocar o DocuForge na Oracle Cloud (Always Free — Gratuito)

Este guia foi feito para quem **nunca usou a Oracle Cloud**. Seguindo estes 6 passos simples, o seu sistema ficará no ar 24 horas por dia, com tela de login segura, banco de dados SQLite e armazenamento real dos anexos (RG, CPF, Cartão de Vacina, ASO e Certificados) **sem pagar mensalidade**.

---

## O que você vai precisar
- Uma conta gratuita na **Oracle Cloud** (ela pede um cartão de crédito apenas para verificar identidade, mas o plano **Always Free** não cobra nada enquanto você usar as máquinas marcadas como *Always Free*).
- Os arquivos deste projeto (baixados em `.zip` ou enviados via GitHub).

---

## Passo 1 — Criar sua conta gratuita na Oracle Cloud
1. Acesse [https://www.oracle.com/br/cloud/free/](https://www.oracle.com/br/cloud/free/) e clique em **Começar gratuitamente**.
2. Preencha seu nome, e-mail e escolha a **Região Principal** (recomendado: **Brazil East (São Paulo)** ou **Brazil Southeast (Vinhedo)**).
3. Conclua a verificação de identidade e aguarde a ativação da conta (geralmente leva de 2 a 10 minutos).

---

## Passo 2 — Criar seu servidor gratuito (VM Ubuntu)
1. No painel da Oracle Cloud, clique no menu lateral (☰) → **Computação (Compute)** → **Instâncias (Instances)**.
2. Clique em **Criar instância (Create instance)**.
3. Configure os campos abaixo:
   - **Nome:** `docuforge`
   - **Imagem e Forma (Image and shape):**
     - Clique em **Alterar imagem** → escolha **Canonical Ubuntu** → versão **24.04** (ou **22.04**).
     - Clique em **Alterar forma** → escolha uma das opções **Sempre gratuito (Always Free)**:
       - **Recomendado:** `Ampere (VM.Standard.A1.Flex)` com **1 ou 2 OCPUs** e **6 a 12 GB de RAM** (muito rápido e 100% grátis).
       - *Alternativa caso Ampere esteja sem estoque na região:* `AMD (VM.Standard.E2.1.Micro)` (1 GB RAM — funciona bem para equipes pequenas).
   - **Rede (Networking):** deixe a opção padrão (cria uma rede pública automaticamente com IPv4 público).
   - **Adicionar chaves SSH:** selecione **Gerar um par de chaves para mim** e clique em **Salvar chave privada** (guarde esse arquivo `.key` em local seguro — você vai usar para entrar no servidor).
   - **Volume de inicialização (Boot volume):** pode manter o padrão (50 GB — gratuito no Always Free, espaço de sobra para milhares de PDFs e fotos de documentos).
4. Clique em **Criar (Create)** e aguarde cerca de 1 minuto até o status ficar verde (**Em execução / Running**).
5. Anote o **Endereço IP público** que aparece na tela (exemplo: `144.22.100.55`).

---

## Passo 3 — Liberar o acesso pela internet (Portas 80 e 443)
Por padrão, a Oracle bloqueia acessos web até você liberar as portas 80 (HTTP) e 443 (HTTPS):

1. Na tela da sua instância `docuforge`, clique no link da **Sub-rede (Subnet)**.
2. Clique na **Lista de Segurança Padrão (Default Security List)**.
3. Clique em **Adicionar regras de entrada (Add Ingress Rules)** e adicione **duas regras**:
   - **Regra 1 (HTTP):**
     - CIDR de origem: `0.0.0.0/0`
     - Protocolo IP: `TCP`
     - Intervalo de portas de destino: `80`
     - Descrição: `DocuForge HTTP`
   - **Regra 2 (HTTPS):**
     - CIDR de origem: `0.0.0.0/0`
     - Protocolo IP: `TCP`
     - Intervalo de portas de destino: `443`
     - Descrição: `DocuForge HTTPS`
4. Clique em **Adicionar regras de entrada**. Pronto!

---

## Passo 4 — Enviar o sistema para o servidor e rodar o instalador automático

### 4.1 Conectar ao servidor (SSH)
No Windows (PowerShell) ou Mac/Linux (Terminal), execute (trocando o caminho da chave e o IP público):

```bash
ssh -i caminho/para/sua-chave.key ubuntu@SEU_IP_PUBLICO
```

> **Dica no Mac/Linux:** se der aviso de permissão na chave, rode antes: `chmod 400 caminho/para/sua-chave.key`.

### 4.2 Enviar os arquivos do projeto
**Opção A — Via GitHub (mais fácil para atualizar depois):**
```bash
git clone https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git docuforge
cd docuforge
```

**Opção B — Enviando o `.zip` do seu computador:**
No seu computador (fora do SSH), envie o arquivo `.zip` do projeto:
```bash
scp -i caminho/para/sua-chave.key docuforge.zip ubuntu@SEU_IP_PUBLICO:~/
```
Depois, dentro do servidor SSH:
```bash
sudo apt-get update && sudo apt-get install -y unzip
unzip docuforge.zip -d docuforge
cd docuforge
```

### 4.3 Executar o script de instalação automática
Dentro da pasta `docuforge`, rode apenas este comando:

```bash
sudo bash deploy/install-oracle-ubuntu.sh
```

O script faz **tudo automaticamente** em ~2 minutos:
- Instala o Node.js 22 LTS e dependências de sistema.
- Faz o build de produção do DocuForge.
- Cria o arquivo `.env` com uma chave de sessão segura.
- Configura o DocuForge como serviço (`systemd`) para iniciar sozinho mesmo se o servidor reiniciar.
- Configura o servidor web **Caddy** (com **HTTPS/cadeado automático** se você informar um domínio, ou acesso direto pelo IP).
- Agenda um **backup diário automático** do banco de dados e de todos os anexos às 03:00 da manhã.

---

## Passo 5 — Primeiro Acesso e Criação de Usuários
1. Abra o navegador e acesse `http://SEU_IP_PUBLICO` (ou `https://seu-dominio.com.br` se você configurou um domínio).
2. No primeiro acesso, o sistema exibirá a tela **Configuração Inicial do Administrador**.
3. Cadastre seu nome, e-mail e uma senha forte (mínimo 8 caracteres).
4. Depois de entrar, abra a aba **Usuários & Acessos** no menu lateral para criar contas para sua equipe:
   - **Administrador:** acesso completo + gestão de usuários.
   - **Operador:** pode cadastrar colaboradores, subir anexos, acompanhar vencimentos e gerar PDFs/ZIPs, sem alterar contas de usuários.

---

## Passo 6 — Backups, Manutenção e Atualizações

### Onde ficam salvos os dados e anexos?
Tudo fica dentro da pasta `data/` do projeto:
- `data/docuforge.db` — banco SQLite com empresas, colaboradores, usuários, histórico e configurações.
- `data/uploads/` — todos os PDFs e imagens (RG, CPF, Cartão de Vacina, ASO, NRs).

### Backups automáticos
Todos os dias às 03:00 da manhã, um arquivo compactado completo é salvo em:
```bash
/var/backups/docuforge/
```
Os últimos 14 dias são mantidos automaticamente. Para baixar um backup para o seu computador a qualquer momento:
```bash
scp -i caminho/para/sua-chave.key ubuntu@SEU_IP_PUBLICO:/var/backups/docuforge/docuforge_backup_*.tar.gz .
```

### Comandos úteis no dia a dia
- **Ver se o sistema está rodando:** `sudo systemctl status docuforge`
- **Reiniciar o sistema:** `sudo systemctl restart docuforge`
- **Ver logs de funcionamento:** `sudo journalctl -u docuforge -n 50`
- **Atualizar após mudanças no código:**
  ```bash
  cd ~/docuforge
  git pull
  npm install
  npm run build
  sudo systemctl restart docuforge
  ```

### Como colocar um domínio próprio com HTTPS (cadeado) depois?
1. No painel onde comprou seu domínio (Registro.br, Cloudflare, GoDaddy, etc.), crie um registro do tipo **A** apontando `rh.suaempresa.com.br` para o `SEU_IP_PUBLICO`.
2. No servidor, edite o arquivo `/etc/caddy/Caddyfile`:
   ```caddyfile
   rh.suaempresa.com.br {
     encode gzip
     reverse_proxy 127.0.0.1:3000
   }
   ```
3. Reinicie o Caddy: `sudo systemctl restart caddy`. O certificado SSL/HTTPS gratuito será gerado automaticamente em poucos segundos.
