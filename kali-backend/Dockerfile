FROM kalilinux/kali-rolling

ENV DEBIAN_FRONTEND=noninteractive

# Install XFCE, Firefox ESR, noVNC, Core Linux utilities, Python, Node.js, Git, GCC/G++, PostgreSQL, SQLite, and OpenJDK 21 (providing both java and javac)
RUN apt-get update && apt-get install -y --no-install-recommends \
    sudo \
    passwd \
    bash \
    zsh \
    coreutils \
    procps \
    iproute2 \
    iputils-ping \
    dnsutils \
    net-tools \
    curl \
    wget \
    git \
    nano \
    vim \
    tree \
    unzip \
    python3 \
    python3-pip \
    nodejs \
    npm \
    gcc \
    g++ \
    postgresql \
    postgresql-contrib \
    sqlite3 \
    openssh-client \
    ca-certificates \
    kali-desktop-xfce \
    firefox-esr \
    xvfb \
    x11vnc \
    novnc \
    websockify \
    openjdk-21-jdk \
    && rm -rf /var/lib/apt/lists/*

# Configure JAVA_HOME and add to PATH
ENV JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
ENV PATH="${JAVA_HOME}/bin:${PATH}"

# Verify Java installation during Docker build step
RUN java -version && \
    javac -version && \
    which java && \
    which javac

# Create non-root developer user `krishna` with sudo access
RUN useradd -m -s /bin/bash -G sudo krishna \
    && echo "krishna:kali" | chpasswd \
    && echo "root:kali" | chpasswd

# Ensure PostgreSQL listens on 127.0.0.1:5432 inside the container (never publicly exposed directly)
RUN service postgresql start && \
    su - postgres -c "psql -c \"CREATE USER krishna WITH SUPERUSER PASSWORD 'kali';\"" && \
    service postgresql stop

# Set up PTY, Java 21, and DB gateway server
WORKDIR /opt/kali-pty
COPY package.json server.js javaRunner.js ./
RUN npm install --omit=dev

EXPOSE 8080 6080

CMD ["sh", "-c", "service postgresql start && Xvfb :1 -screen 0 1366x768x24 & sleep 1 && DISPLAY=:1 su - krishna -c 'startxfce4 &' && x11vnc -display :1 -nopw -listen 127.0.0.1 -forever -shared & websockify --web=/usr/share/novnc/ 6080 127.0.0.1:5900 & node /opt/kali-pty/server.js"]
