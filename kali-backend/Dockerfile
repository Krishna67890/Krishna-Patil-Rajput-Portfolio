FROM kalilinux/kali-rolling

ENV DEBIAN_FRONTEND=noninteractive

# Install XFCE, Firefox ESR, noVNC, Core Linux utilities, Python, Node.js, Git, GCC/G++, PostgreSQL & SQLite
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
    && rm -rf /var/lib/apt/lists/*

# Install OpenJDK 21 from Kali APT if present; otherwise install official Eclipse Temurin JDK 21 and verify
RUN apt-get update && \
    if apt-cache show openjdk-21-jdk >/dev/null 2>&1; then \
      apt-get install -y --no-install-recommends openjdk-21-jdk; \
    else \
      ARCH="$(dpkg --print-architecture)" && \
      ADOPTIUM_ARCH="$([ "$ARCH" = "arm64" ] && echo "aarch64" || echo "x64")" && \
      mkdir -p /opt/java-21 && \
      curl -fsSL "https://api.adoptium.net/v3/binary/latest/21/ga/linux/${ADOPTIUM_ARCH}/jdk/hotspot/normal/eclipse" -o /tmp/jdk21.tar.gz && \
      tar -xzf /tmp/jdk21.tar.gz -C /opt/java-21 --strip-components=1 && \
      rm -f /tmp/jdk21.tar.gz && \
      ln -sf /opt/java-21/bin/java /usr/bin/java && \
      ln -sf /opt/java-21/bin/javac /usr/bin/javac && \
      ln -sf /opt/java-21/bin/jar /usr/bin/jar; \
    fi && \
    rm -rf /var/lib/apt/lists/* && \
    JAVA_BIN="$(readlink -f "$(which javac)")" && \
    DETECTED_HOME="$(dirname "$(dirname "$JAVA_BIN")")" && \
    echo "export JAVA_HOME=${DETECTED_HOME}" > /etc/profile.d/java21.sh && \
    echo 'export PATH="$JAVA_HOME/bin:$PATH"' >> /etc/profile.d/java21.sh && \
    java -version && javac -version

ENV JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
ENV PATH="${JAVA_HOME}/bin:${PATH}"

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

CMD ["sh", "-c", "export JAVA_HOME=$(dirname $(dirname $(readlink -f $(which javac)))) && service postgresql start && Xvfb :1 -screen 0 1366x768x24 & sleep 1 && DISPLAY=:1 su - krishna -c 'startxfce4 &' && x11vnc -display :1 -nopw -listen 127.0.0.1 -forever -shared & websockify --web=/usr/share/novnc/ 6080 127.0.0.1:5900 & node /opt/kali-pty/server.js"]
